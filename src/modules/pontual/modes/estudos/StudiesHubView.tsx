import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  FileText,
  Layers,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type {
  CalendarWorkspaceData,
  ProfessorProfile,
  StudyDocument,
  StudyFlashcardReviewEntry,
  StudySubTab,
} from '../../../../core/types/vault';
import { STUDY_SUBTABS_REGISTRY } from '../../../../core/registry/moduleModesRegistry';
import { createNewFsrsCard, reviewFsrsCard } from '../../../../shared/utils/fsrsEngine';
import { TimetableView } from './tabs/TimetableView';
import { ProfessorsView } from './tabs/ProfessorsView';
import { StudyGalleryView } from './tabs/StudyGalleryView';
import { BlackboardGalleryView } from './tabs/BlackboardGalleryView';
import { AccessibleTooltip } from '../../../../shared/ui';
import { useAiConfig } from '../../../../core/hooks/useAiConfig';
import { AiOptionalBanner } from '../../../../shared/components/AiOptionalBanner';
import {
  generateFlashcardsWithAi,
  type AiFlashcardDraft,
  type AiFlashcardSourceType,
} from './studyAiHelpers';

interface StudiesHubViewProps {
  data: CalendarWorkspaceData;
  subTab: StudySubTab;
  onSelectSubTab: (tab: StudySubTab) => void;
  activeProfessorId: string | null;
  onSelectProfessorId: (id: string | null) => void;
  activeStudyDocId: string | null;
  onSelectStudyDocId: (id: string | null) => void;
  onUpdateData: (updater: (prev: CalendarWorkspaceData) => CalendarWorkspaceData) => void;
  onCreateStudyDocForSubject: (subject: string, profId?: string) => void;
  onCreateStudyDocForProfessor: (prof: ProfessorProfile) => void;
  onOpenCalendar: () => void;
  externalCreateTrigger?: number;
  onNotify?: (msg: string) => void;
}

export interface GeneratedFlashcard {
  id: string;
  legacyId?: string;
  subject: string;
  sourceTitle: string;
  front: string;
  back: string;
  hint?: string;
  isAi?: boolean;
}

type FlashcardMark = 'remembered' | 'review';

const SUBTABS = STUDY_SUBTABS_REGISTRY;

function hashFlashcardKey(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function getNextCardIndexAfterMark(
  currentIndex: number,
  status: FlashcardMark,
  onlyReviewMode: boolean
): number {
  if (onlyReviewMode && status === 'remembered') {
    return currentIndex;
  }
  return currentIndex + 1;
}

export function generateFlashcardsFromDocs(docs: StudyDocument[]): GeneratedFlashcard[] {
  const cards: GeneratedFlashcard[] = [];
  const seen = new Set<string>();
  const usedIds = new Set<string>();

  const pushCard = (
    docId: string,
    subject: string,
    sourceTitle: string,
    frontRaw: string,
    backRaw: string
  ) => {
    const front = frontRaw.trim();
    const back = backRaw.trim();
    if (!front || !back || front.toLowerCase() === back.toLowerCase()) return;
    const key = `${front.toLowerCase()}::${back.slice(0, 60).toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    const baseId = `fc_${docId}_${hashFlashcardKey(front.toLowerCase())}`;
    let stableId = baseId;
    let suffix = 2;
    while (usedIds.has(stableId)) {
      stableId = `${baseId}_${suffix++}`;
    }
    usedIds.add(stableId);
    cards.push({
      id: stableId,
      legacyId: `fc_${cards.length + 1}`,
      subject: subject.trim() || 'Estudos',
      sourceTitle: sourceTitle.trim() || 'Anotação',
      front,
      back,
    });
  };

  for (const doc of docs) {
    const startCount = cards.length;
    const blocks = doc.blocks || [];

    // 1. Heading -> following content blocks
    for (let i = 0; i < blocks.length; i += 1) {
      const b = blocks[i];
      const text = (b.content || '').trim();
      if (!text) continue;
      if (b.type === 'h1' || b.type === 'h2' || b.type === 'h3') {
        const answers: string[] = [];
        for (let j = i + 1; j < blocks.length; j += 1) {
          const next = blocks[j];
          if (next.type === 'h1' || next.type === 'h2' || next.type === 'h3') break;
          if (next.content?.trim()) answers.push(next.content.trim());
          if (answers.length >= 3) break;
        }
        if (answers.length > 0) {
          pushCard(doc.id, doc.subject, doc.title, text, answers.join('\n'));
        }
      } else if (
        b.type === 'bullet' ||
        b.type === 'numbered' ||
        b.type === 'paragraph' ||
        b.type === 'callout' ||
        b.type === 'quote'
      ) {
        // 2. Definition / Q&A separator (`:` or `—` or `->`)
        const sepMatch = text.match(/^([^:—\n]{3,80})(?:\s*[:—]\s*|\s*->\s*)(.{6,})$/);
        if (sepMatch) {
          pushCard(doc.id, doc.subject, doc.title, sepMatch[1], sepMatch[2]);
        }
      }
    }

    // 3. Fallback card from document title + summary or first text blocks
    if (cards.length === startCount) {
      const fallbackBack =
        doc.summary?.trim() ||
        blocks
          .map((b) => (b.content || '').trim())
          .filter(Boolean)
          .slice(0, 3)
          .join('\n');
      if (fallbackBack) {
        pushCard(doc.id, doc.subject, doc.title, doc.title, fallbackBack);
      }
    }
  }

  return cards;
}

export function StudiesHubView({
  data,
  subTab,
  onSelectSubTab,
  activeProfessorId,
  onSelectProfessorId,
  activeStudyDocId,
  onSelectStudyDocId,
  onUpdateData,
  onCreateStudyDocForSubject,
  onCreateStudyDocForProfessor,
  onOpenCalendar,
  externalCreateTrigger,
  onNotify,
}: StudiesHubViewProps) {
  const { ready: aiReady } = useAiConfig();
  const [flashcardsMode, setFlashcardsMode] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [onlyReviewMode, setOnlyReviewMode] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // AI Flashcard Generator state
  const [aiGenOpen, setAiGenOpen] = useState(false);
  const [showAiOfflineBanner, setShowAiOfflineBanner] = useState(false);
  const [aiSourceType, setAiSourceType] = useState<AiFlashcardSourceType>('doc');
  const [selectedDocId, setSelectedDocId] = useState<string>('');
  const [selectedPhotoId, setSelectedPhotoId] = useState<string>('');
  const [topicInput, setTopicInput] = useState('');
  const [topicSubject, setTopicSubject] = useState('');
  const [aiCardCount, setAiCardCount] = useState(6);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiGenError, setAiGenError] = useState<{ message: string; hint?: string } | null>(null);
  const [aiDrafts, setAiDrafts] = useState<AiFlashcardDraft[]>([]);

  // Inline edit state for saved AI flashcards
  const [editingAiCardId, setEditingAiCardId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editHint, setEditHint] = useState('');
  const [editSubject, setEditSubject] = useState('');

  useEffect(() => {
    if (aiReady) setShowAiOfflineBanner(false);
  }, [aiReady]);

  const blackboardPhotos = useMemo(
    () => data.blackboardPhotos || [],
    [data.blackboardPhotos]
  );

  useEffect(() => {
    if (!selectedDocId && data.studyDocs.length > 0) {
      setSelectedDocId(data.studyDocs[0].id);
    }
  }, [data.studyDocs, selectedDocId]);

  useEffect(() => {
    if (!selectedPhotoId && blackboardPhotos.length > 0) {
      setSelectedPhotoId(blackboardPhotos[0].id);
    }
  }, [blackboardPhotos, selectedPhotoId]);
  const persistedReviews = useMemo(
    () => data.flashcardReviews || {},
    [data.flashcardReviews]
  );
  const marks = useMemo<Record<string, FlashcardMark>>(() => {
    const out: Record<string, FlashcardMark> = {};
    for (const [id, entry] of Object.entries(persistedReviews)) {
      if (entry?.status) out[id] = entry.status;
    }
    return out;
  }, [persistedReviews]);

  // AI-generated flashcards scoped exclusively to this space (persisted in Vault & synced to Drive)
  const aiCards: GeneratedFlashcard[] = useMemo(
    () => (data.aiFlashcards || []).map((c) => ({ ...c, isAi: true })),
    [data.aiFlashcards]
  );
  const setAiCards = (
    updater:
      | GeneratedFlashcard[]
      | ((prev: GeneratedFlashcard[]) => GeneratedFlashcard[])
  ) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => {
      const prevById = new Map((prev.aiFlashcards || []).map((c) => [c.id, c]));
      const current = (prev.aiFlashcards || []).map((c) => ({ ...c, isAi: true }));
      const next = typeof updater === 'function' ? updater(current) : updater;
      return {
        ...prev,
        aiFlashcards: next.map((c) => ({
          ...c,
          isAi: true,
          updatedAt: prevById.get(c.id)?.updatedAt || nowIso,
        })),
      };
    });
  };
  const [confirmClearAi, setConfirmClearAi] = useState(false);
  useEffect(() => {
    if (!confirmClearAi) return;
    const t = window.setTimeout(() => setConfirmClearAi(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmClearAi]);

  const allFlashcards = useMemo(() => {
    const docCards = generateFlashcardsFromDocs(data.studyDocs);
    return [...aiCards, ...docCards];
  }, [aiCards, data.studyDocs]);

  const flashcardSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const c of allFlashcards) set.add(c.subject);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [allFlashcards]);

  const getCardReview = (card: GeneratedFlashcard): StudyFlashcardReviewEntry | undefined =>
    persistedReviews[card.id] ?? (card.legacyId ? persistedReviews[card.legacyId] : undefined);

  const deck = useMemo(() => {
    let list =
      subjectFilter === 'all'
        ? [...allFlashcards]
        : allFlashcards.filter((c) => c.subject === subjectFilter);
    if (onlyReviewMode) {
      const nowMs = Date.now();
      list = list.filter((c) => {
        const rev = persistedReviews[c.id] ?? (c.legacyId ? persistedReviews[c.legacyId] : undefined);
        const mark = marks[c.id] ?? (c.legacyId ? marks[c.legacyId] : undefined);
        return mark === 'review' || (rev && rev.dueAt <= nowMs);
      });
    }
    if (shuffleSeed > 0) {
      const rank = (id: string) =>
        parseInt(hashFlashcardKey(`${shuffleSeed}:${id}`), 36);
      list.sort((a, b) => rank(a.id) - rank(b.id));
    }
    return list;
  }, [allFlashcards, marks, onlyReviewMode, persistedReviews, shuffleSeed, subjectFilter]);

  const rememberedCount = useMemo(
    () => Object.values(marks).filter((m) => m === 'remembered').length,
    [marks]
  );
  const reviewCount = useMemo(
    () => Object.values(marks).filter((m) => m === 'review').length,
    [marks]
  );

  const safeIndex = deck.length > 0 ? Math.min(cardIndex, deck.length) : 0;
  const activeCard = safeIndex < deck.length ? deck[safeIndex] : null;
  const activeCardReview = activeCard ? getCardReview(activeCard) : undefined;

  const dueCount = useMemo(() => {
    const nowMs = Date.now();
    return allFlashcards.filter((c) => {
      const rev = persistedReviews[c.id] ?? (c.legacyId ? persistedReviews[c.legacyId] : undefined);
      return rev && (rev.status === 'review' || rev.dueAt <= nowMs);
    }).length;
  }, [allFlashcards, persistedReviews]);

  const markCard = (status: FlashcardMark) => {
    if (!activeCard) return;
    const nowMs = Date.now();
    const prevReview = getCardReview(activeCard);
    const baseFsrs = prevReview
      ? {
          difficulty: prevReview.difficulty,
          stability: prevReview.stability,
          reps: prevReview.reps,
          lapses: prevReview.lapses,
          lastReviewAt: prevReview.lastReviewAt,
          dueAt: prevReview.dueAt,
        }
      : createNewFsrsCard(nowMs);
    const scheduled = reviewFsrsCard(baseFsrs, status === 'remembered' ? 3 : 1, {
      nowMs,
      targetRetention: 0.9,
    });
    const nextEntry: StudyFlashcardReviewEntry = {
      status,
      ...scheduled.nextState,
      intervalDays: scheduled.intervalDays,
    };

    onUpdateData((prev) => {
      const nextReviews = { ...(prev.flashcardReviews || {}) };
      nextReviews[activeCard.id] = nextEntry;
      if (activeCard.legacyId && activeCard.legacyId !== activeCard.id) {
        delete nextReviews[activeCard.legacyId];
      }
      return {
        ...prev,
        flashcardReviews: nextReviews,
      };
    });

    setFlipped(false);
    setShowHint(false);
    setCardIndex((prev) => getNextCardIndexAfterMark(prev, status, onlyReviewMode));
  };

  const resetSession = (reviewOnly = false) => {
    setOnlyReviewMode(reviewOnly);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
    setEditingAiCardId(null);
    if (!reviewOnly) {
      onUpdateData((prev) => ({
        ...prev,
        flashcardReviews: {},
      }));
    }
  };

  const handleOpenAiGenerator = () => {
    if (!aiReady) {
      setShowAiOfflineBanner(true);
      setAiGenOpen(false);
      return;
    }
    setShowAiOfflineBanner(false);
    setAiGenError(null);
    if (!aiGenOpen) {
      if (data.studyDocs.length > 0) setAiSourceType('doc');
      else if (blackboardPhotos.length > 0) setAiSourceType('blackboard');
      else setAiSourceType('topic');
    }
    setAiGenOpen((v) => !v);
  };

  const handleGenerateAiDrafts = async () => {
    if (!aiReady) {
      setShowAiOfflineBanner(true);
      setAiGenOpen(false);
      return;
    }
    setAiGenError(null);
    setAiGenerating(true);
    try {
      const chosenDoc = data.studyDocs.find((d) => d.id === selectedDocId);
      const chosenPhoto = blackboardPhotos.find((p) => p.id === selectedPhotoId);
      const res = await generateFlashcardsWithAi({
        sourceType: aiSourceType,
        doc: aiSourceType === 'doc' ? chosenDoc : undefined,
        photo: aiSourceType === 'blackboard' ? chosenPhoto : undefined,
        topic: aiSourceType === 'topic' ? topicInput : undefined,
        subject: aiSourceType === 'topic' ? topicSubject : undefined,
        count: aiCardCount,
      });
      if (!res.ok || !res.cards) {
        setAiGenError({
          message: res.error || 'Não foi possível gerar flashcards com IA.',
          hint: res.hint,
        });
        return;
      }
      setAiDrafts(res.cards);
    } finally {
      setAiGenerating(false);
    }
  };

  const updateAiDraft = (id: string, patch: Partial<AiFlashcardDraft>) => {
    setAiDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const removeAiDraft = (id: string) => {
    setAiDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const confirmAiDrafts = () => {
    const valid = aiDrafts
      .map((d) => ({
        ...d,
        front: d.front.trim(),
        back: d.back.trim(),
        hint: d.hint?.trim() || undefined,
        subject: d.subject.trim() || 'Estudos',
      }))
      .filter((d) => d.front && d.back);
    if (valid.length === 0) return;

    setAiCards((prev) => [
      ...valid.map((d) => ({
        id: d.id,
        subject: d.subject,
        sourceTitle: d.sourceTitle,
        front: d.front,
        back: d.back,
        hint: d.hint,
        isAi: true,
      })),
      ...prev,
    ]);
    setAiDrafts([]);
    setAiGenOpen(false);
    setSubjectFilter('all');
    setOnlyReviewMode(false);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
    onNotify?.(
      valid.length === 1
        ? '1 flashcard de IA adicionado ao baralho!'
        : `${valid.length} flashcards de IA adicionados ao baralho!`
    );
  };

  const startEditingAiCard = (card: GeneratedFlashcard) => {
    setEditingAiCardId(card.id);
    setEditSubject(card.subject);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditHint(card.hint || '');
  };

  const saveEditingAiCard = () => {
    if (!editingAiCardId) return;
    const front = editFront.trim();
    const back = editBack.trim();
    if (!front || !back) return;
    const subject = editSubject.trim() || 'Estudos';
    const hint = editHint.trim() || undefined;
    setAiCards((prev) =>
      prev.map((c) =>
        c.id === editingAiCardId ? { ...c, subject, front, back, hint } : c
      )
    );
    setEditingAiCardId(null);
    onNotify?.('Flashcard atualizado!');
  };

  const deleteSingleAiCard = (cardId: string) => {
    onUpdateData((prev) => {
      const nextReviews = { ...(prev.flashcardReviews || {}) };
      delete nextReviews[cardId];
      return {
        ...prev,
        aiFlashcards: (prev.aiFlashcards || []).filter((c) => c.id !== cardId),
        flashcardReviews: nextReviews,
      };
    });
    if (editingAiCardId === cardId) setEditingAiCardId(null);
    setFlipped(false);
    setShowHint(false);
    setCardIndex((prev) => Math.max(0, Math.min(prev, Math.max(0, deck.length - 2))));
    onNotify?.('Flashcard de IA excluído.');
  };

  const markCardRef = useRef(markCard);
  markCardRef.current = markCard;
  const activeCardHasHintRef = useRef(false);
  activeCardHasHintRef.current = Boolean(activeCard?.hint);

  useEffect(() => {
    if (!flashcardsMode || !activeCard) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setFlipped((v) => !v);
      } else if (e.key === '1' || e.key === 'ArrowLeft') {
        e.preventDefault();
        markCardRef.current('review');
      } else if (e.key === '2' || e.key === 'ArrowRight') {
        e.preventDefault();
        markCardRef.current('remembered');
      } else if (e.key.toLowerCase() === 'h' && activeCardHasHintRef.current) {
        e.preventDefault();
        setShowHint(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flashcardsMode, activeCard?.id]);

  return (
    <div className="h-full flex flex-col bg-transparent">
      {/* Visual top subtab bar */}
      <div className="h-11 sm:h-12 px-2.5 sm:px-4 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {SUBTABS.map(({ id, label, accent, icon: Icon }) => {
          const active = !flashcardsMode && subTab === id;
          const count =
            id === 'professores'
              ? data.professors.length
              : id === 'materiais'
                ? data.studyDocs.length
                : id === 'lousa'
                  ? (data.blackboardPhotos || []).length
                  : 0;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setFlashcardsMode(false);
                onSelectSubTab(id);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)]/55 text-[var(--cg-accent-text)]'
                  : 'bg-transparent border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
              }`}
            >
              <span
                className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: active ? `${accent}26` : `${accent}14`,
                  color: accent,
                }}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span>{label}</span>
              {count > 0 && (
                <span className="font-mono text-[10px] tabular-nums opacity-75">{count}</span>
              )}
            </button>
          );
        })}

        {/* Quick Review Flashcards Mode Tab */}
        <button
          type="button"
          aria-current={flashcardsMode ? 'page' : undefined}
          onClick={() => {
            setFlashcardsMode(true);
            setCardIndex(0);
            setFlipped(false);
            setShowHint(false);
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            flashcardsMode
              ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)]/55 text-[var(--cg-accent-text)]'
              : 'bg-transparent border-transparent text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--cg-surface-soft)]'
          }`}
        >
          <span
            className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
            style={{
              backgroundColor: flashcardsMode ? 'rgba(56, 189, 248, 0.24)' : 'rgba(56, 189, 248, 0.14)',
              color: '#38BDF8',
            }}
          >
            <Layers className="w-3.5 h-3.5" />
          </span>
          <span>Flashcards</span>
          {allFlashcards.length > 0 && (
            <span className="font-mono text-[10px] tabular-nums opacity-75">
              {allFlashcards.length}
            </span>
          )}
        </button>
      </div>

      {/* Subtab Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {flashcardsMode ? (
          <div className="h-full overflow-y-auto px-4 pt-4 pb-20 sm:p-5 md:pb-6 flex flex-col items-center odira-scroll">
            <div className="w-full max-w-2xl space-y-4">
              {/* Header & Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <AccessibleTooltip
                  content="Gerados localmente a partir dos seus materiais de estudo."
                  side="right"
                >
                  <h2 tabIndex={0} className="text-base font-semibold text-[var(--cg-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] rounded">
                    Revisão Rápida · Flashcards
                  </h2>
                </AccessibleTooltip>
                <div className="flex flex-wrap items-center gap-2">
                  <AccessibleTooltip content="Gerar flashcards com IA a partir de materiais, lousas ou tópico" side="top">
                    <button
                      type="button"
                      onClick={handleOpenAiGenerator}
                      aria-label="Gerar flashcards com IA"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        aiGenOpen
                          ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)]/55 text-[var(--cg-accent-text)]'
                          : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-[var(--cg-accent-text)] hover:border-[var(--cg-accent)]/50'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Gerar com IA</span>
                    </button>
                  </AccessibleTooltip>
                  <select
                    value={subjectFilter}
                    onChange={(e) => {
                      setSubjectFilter(e.target.value);
                      setCardIndex(0);
                      setFlipped(false);
                      setShowHint(false);
                    }}
                    aria-label="Filtrar matéria dos flashcards"
                    className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  >
                    <option value="all">Todas as matérias</option>
                    {flashcardSubjects.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <AccessibleTooltip content="Embaralhar cartas" side="top">
                    <button
                      type="button"
                      onClick={() => {
                        setShuffleSeed((s) => s + 1);
                        setCardIndex(0);
                        setFlipped(false);
                        setShowHint(false);
                      }}
                      aria-label="Embaralhar cartas"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] whitespace-nowrap shrink-0"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Embaralhar</span>
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content="Reiniciar sessão" side="top">
                    <button
                      type="button"
                      onClick={() => resetSession(false)}
                      aria-label="Reiniciar sessão"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reiniciar</span>
                    </button>
                  </AccessibleTooltip>
                  {aiCards.length > 0 && (
                    <AccessibleTooltip
                      content={
                        confirmClearAi
                          ? 'Clique novamente para confirmar limpeza dos baralhos IA'
                          : 'Limpar baralhos gerados localmente por IA'
                      }
                      side="top"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirmClearAi) {
                            setConfirmClearAi(true);
                            return;
                          }
                          setAiCards([]);
                          setSubjectFilter('all');
                          setCardIndex(0);
                          setConfirmClearAi(false);
                        }}
                        aria-label={confirmClearAi ? 'Confirmar limpar baralhos IA' : 'Limpar baralhos IA'}
                        className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          confirmClearAi
                            ? 'bg-rose-600 border-rose-500 text-white font-semibold'
                            : 'bg-[var(--cg-surface)] border-[var(--cg-border)] text-rose-300/80 hover:text-rose-200'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {confirmClearAi && <span>Limpar?</span>}
                      </button>
                    </AccessibleTooltip>
                  )}
                </div>
              </div>

              {/* Optional AI Offline Banner */}
              {showAiOfflineBanner && !aiReady && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <AiOptionalBanner
                      compact
                      message="IA opcional desligada. O gerador local de flashcards continua funcionando normalmente."
                    />
                  </div>
                  <AccessibleTooltip content="Fechar aviso" side="left">
                    <button
                      type="button"
                      onClick={() => setShowAiOfflineBanner(false)}
                      aria-label="Fechar aviso de IA desligada"
                      className="p-1.5 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/5 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </AccessibleTooltip>
                </div>
              )}

              {/* AI Flashcards Generator Panel */}
              {aiGenOpen && aiReady && (
                <div className="p-4 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-accent)]/35 space-y-3.5 shadow-lg">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[var(--cg-accent-text)]" />
                      <h3 className="text-xs font-semibold text-[var(--cg-ink)]">
                        Gerador de Flashcards com IA
                      </h3>
                    </div>
                    <AccessibleTooltip content="Fechar gerador de IA" side="left">
                      <button
                        type="button"
                        onClick={() => setAiGenOpen(false)}
                        aria-label="Fechar gerador de flashcards com IA"
                        className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </AccessibleTooltip>
                  </div>

                  {/* Source Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'doc', label: 'Material de estudo', icon: FileText },
                        { id: 'blackboard', label: 'Lousa', icon: Camera },
                        { id: 'topic', label: 'Tópico livre', icon: Type },
                      ] as const
                    ).map(({ id, label, icon: SourceIcon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setAiSourceType(id);
                          setAiGenError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          aiSourceType === id
                            ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)]/50 text-[var(--cg-accent-text)]'
                            : 'bg-[var(--cg-bg)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                        }`}
                      >
                        <SourceIcon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Source Inputs */}
                  {aiSourceType === 'doc' && (
                    <div className="space-y-1.5">
                      {data.studyDocs.length === 0 ? (
                        <p className="text-xs text-[var(--cg-ink-muted)]">
                          Nenhum material de estudo cadastrado ainda. Use “Tópico livre” ou crie um material na aba Materiais.
                        </p>
                      ) : (
                        <select
                          value={selectedDocId}
                          onChange={(e) => setSelectedDocId(e.target.value)}
                          aria-label="Selecionar material de estudo"
                          className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                        >
                          {data.studyDocs.map((doc) => (
                            <option key={doc.id} value={doc.id}>
                              {doc.title || 'Sem título'}
                              {doc.subject ? ` · ${doc.subject}` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  {aiSourceType === 'blackboard' && (
                    <div className="space-y-1.5">
                      {blackboardPhotos.length === 0 ? (
                        <p className="text-xs text-[var(--cg-ink-muted)]">
                          Nenhuma foto de lousa cadastrada ainda. Envie fotos na aba Lousa ou use “Tópico livre”.
                        </p>
                      ) : (
                        <select
                          value={selectedPhotoId}
                          onChange={(e) => setSelectedPhotoId(e.target.value)}
                          aria-label="Selecionar foto de lousa"
                          className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                        >
                          {blackboardPhotos.map((photo) => (
                            <option key={photo.id} value={photo.id}>
                              {photo.subject || 'Geral'} · {photo.date}
                              {photo.caption ? ` · ${photo.caption}` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  {aiSourceType === 'topic' && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={topicSubject}
                        onChange={(e) => setTopicSubject(e.target.value)}
                        placeholder="Matéria (opcional, ex.: Biologia)"
                        aria-label="Matéria do tópico livre"
                        className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                      />
                      <textarea
                        rows={3}
                        value={topicInput}
                        onChange={(e) => setTopicInput(e.target.value)}
                        placeholder="Digite um tópico, conceito ou cole um trecho de estudo (ex.: Mitose e meiose, Leis de Newton, Revolução Industrial...)"
                        aria-label="Tópico livre para gerar flashcards"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)] resize-none"
                      />
                    </div>
                  )}

                  {/* Count & Generate action */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-[var(--cg-ink-muted)]">
                      <span>Quantidade:</span>
                      <select
                        value={aiCardCount}
                        onChange={(e) => setAiCardCount(Number(e.target.value))}
                        aria-label="Quantidade de flashcards para gerar"
                        className="px-2 py-1 text-xs rounded-md bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                      >
                        {[4, 6, 8, 10].map((n) => (
                          <option key={n} value={n}>
                            {n} cards
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={
                        aiGenerating ||
                        (aiSourceType === 'doc' && data.studyDocs.length === 0) ||
                        (aiSourceType === 'blackboard' && blackboardPhotos.length === 0) ||
                        (aiSourceType === 'topic' && !topicInput.trim())
                      }
                      onClick={() => void handleGenerateAiDrafts()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                    >
                      {aiGenerating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {aiGenerating
                          ? 'Gerando prévia...'
                          : aiDrafts.length > 0
                            ? 'Regerar prévia'
                            : 'Gerar prévia'}
                      </span>
                    </button>
                  </div>

                  {aiGenError && (
                    <div className="px-3 py-2 rounded-lg border border-rose-500/25 bg-rose-500/10 text-xs text-rose-200">
                      <span>{aiGenError.message}</span>
                      {aiGenError.hint && (
                        <span className="text-rose-200/75 ml-1.5">({aiGenError.hint})</span>
                      )}
                    </div>
                  )}

                  {/* Editable Drafts Preview */}
                  {aiDrafts.length > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-[var(--cg-border)]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--cg-ink)]">
                          Prévia editável ({aiDrafts.length}{' '}
                          {aiDrafts.length === 1 ? 'card' : 'cards'})
                        </span>
                        <button
                          type="button"
                          onClick={() => setAiDrafts([])}
                          className="text-[11px] text-[var(--cg-ink-muted)] hover:text-rose-300 cursor-pointer"
                        >
                          Descartar tudo
                        </button>
                      </div>

                      <div className="max-h-72 overflow-y-auto space-y-2 pr-1 odira-scroll">
                        {aiDrafts.map((draft, idx) => (
                          <div
                            key={draft.id}
                            className="p-2.5 rounded-xl bg-[var(--cg-bg)] border border-[var(--cg-border)] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--cg-ink-muted)]">
                                Card #{idx + 1} · {draft.subject}
                              </span>
                              <AccessibleTooltip content="Descartar este card" side="left">
                                <button
                                  type="button"
                                  onClick={() => removeAiDraft(draft.id)}
                                  aria-label={`Descartar card ${idx + 1}`}
                                  className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </AccessibleTooltip>
                            </div>
                            <input
                              type="text"
                              value={draft.front}
                              onChange={(e) => updateAiDraft(draft.id, { front: e.target.value })}
                              placeholder="Frente (Pergunta)"
                              aria-label={`Frente do card ${idx + 1}`}
                              className="w-full px-2.5 py-1.5 text-xs font-medium rounded-md bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                            />
                            <textarea
                              rows={2}
                              value={draft.back}
                              onChange={(e) => updateAiDraft(draft.id, { back: e.target.value })}
                              placeholder="Verso (Resposta)"
                              aria-label={`Verso do card ${idx + 1}`}
                              className="w-full px-2.5 py-1.5 text-xs rounded-md bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)] resize-none"
                            />
                            <input
                              type="text"
                              value={draft.hint || ''}
                              onChange={(e) => updateAiDraft(draft.id, { hint: e.target.value })}
                              placeholder="Dica opcional..."
                              aria-label={`Dica do card ${idx + 1}`}
                              className="w-full px-2.5 py-1 text-[11px] rounded-md bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setAiDrafts([])}
                          className="px-3 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={confirmAiDrafts}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            Adicionar {aiDrafts.length}{' '}
                            {aiDrafts.length === 1 ? 'card' : 'cards'} ao baralho
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Session Progress & Counters */}
              <div className="p-3 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)] space-y-2">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-[var(--cg-ink-muted)]">
                    {deck.length === 0
                      ? '0 cartas'
                      : `${Math.min(safeIndex + 1, deck.length)} / ${deck.length}`}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-400">Lembrei: {rememberedCount}</span>
                    <span className="text-amber-400">Revisar: {reviewCount}</span>
                    {dueCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOnlyReviewMode((v) => !v);
                          setCardIndex(0);
                          setFlipped(false);
                        }}
                        className={`px-1.5 py-0.5 rounded border text-[10px] transition-colors cursor-pointer ${
                          onlyReviewMode
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-amber-400/35 text-amber-300 hover:bg-amber-500/15'
                        }`}
                      >
                        FSRS ({dueCount})
                      </button>
                    )}
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[var(--cg-accent)] transition-all duration-300"
                    style={{
                      width: `${
                        deck.length === 0
                          ? 0
                          : Math.min(100, Math.round((safeIndex / deck.length) * 100))
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Deck Body */}
              {allFlashcards.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] text-center space-y-3">
                  <Layers className="w-8 h-8 mx-auto text-[var(--cg-ink-muted)] opacity-60" />
                  <div className="text-sm font-medium text-[var(--cg-ink)]">
                    Nenhum flashcard disponível ainda
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleOpenAiGenerator}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--cg-accent)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Gerar flashcards com IA</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFlashcardsMode(false);
                        onSelectSubTab('materiais');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] text-xs font-medium cursor-pointer"
                    >
                      Ir para Materiais
                    </button>
                  </div>
                </div>
              ) : !activeCard ? (
                <div className="p-8 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] text-center space-y-4">
                  <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-400" />
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-[var(--cg-ink)]">
                      Sessão concluída!
                    </h3>
                    <p className="text-xs text-[var(--cg-ink-muted)]">
                      Você marcou <strong className="text-emerald-400">{rememberedCount}</strong>{' '}
                      como Lembrei e <strong className="text-amber-400">{reviewCount}</strong> para
                      Revisar.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {reviewCount > 0 && (
                      <button
                        type="button"
                        onClick={() => resetSession(true)}
                        className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-medium hover:bg-amber-500/30"
                      >
                        Revisar apenas pendentes ({reviewCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => resetSession(false)}
                      className="px-4 py-2 rounded-xl bg-[var(--cg-accent)] text-white text-xs font-medium"
                    >
                      Recomeçar baralho completo
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Inline AI Card Editor */}
                  {activeCard.isAi && editingAiCardId === activeCard.id ? (
                    <div className="p-5 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-accent)]/50 space-y-3 shadow-xl">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--cg-ink)]">
                          Editar flashcard de IA
                        </span>
                        <AccessibleTooltip content="Cancelar edição" side="left">
                          <button
                            type="button"
                            onClick={() => setEditingAiCardId(null)}
                            aria-label="Cancelar edição do flashcard"
                            className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </AccessibleTooltip>
                      </div>
                      <input
                        type="text"
                        value={editSubject}
                        onChange={(e) => setEditSubject(e.target.value)}
                        placeholder="Matéria"
                        aria-label="Matéria do flashcard"
                        className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                      />
                      <input
                        type="text"
                        value={editFront}
                        onChange={(e) => setEditFront(e.target.value)}
                        placeholder="Frente (Pergunta)"
                        aria-label="Frente do flashcard"
                        className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                      />
                      <textarea
                        rows={3}
                        value={editBack}
                        onChange={(e) => setEditBack(e.target.value)}
                        placeholder="Verso (Resposta)"
                        aria-label="Verso do flashcard"
                        className="w-full px-3 py-2 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)] resize-none"
                      />
                      <input
                        type="text"
                        value={editHint}
                        onChange={(e) => setEditHint(e.target.value)}
                        placeholder="Dica (opcional)"
                        aria-label="Dica do flashcard"
                        className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingAiCardId(null)}
                          className="px-3 py-1.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={!editFront.trim() || !editBack.trim()}
                          onClick={saveEditingAiCard}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[var(--cg-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Salvar</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                  /* Flip Card */
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setFlipped((v) => !v)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setFlipped((v) => !v);
                      }
                    }}
                    className={`w-full min-h-[250px] p-6 sm:p-8 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between shadow-xl cursor-pointer ${
                      flipped
                        ? 'bg-[var(--cg-surface-soft)] border-[#38BDF8]/60'
                        : 'bg-[var(--cg-surface)] border-[var(--cg-border)] hover:border-[#38BDF8]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] font-medium">
                          {activeCard.subject}
                        </span>
                        {activeCard.isAi && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-500/15 border border-violet-400/30 text-violet-300 text-[10px] font-semibold">
                            IA
                          </span>
                        )}
                        {activeCardReview && (
                          <span className="px-1.5 py-0.5 rounded bg-[#38BDF8]/12 border border-[#38BDF8]/30 text-[#7DD3FC] font-mono tabular-nums text-[10px]">
                            FSRS +{activeCardReview.intervalDays}d
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {activeCard.isAi && (
                          <>
                            <AccessibleTooltip content="Editar flashcard de IA" side="top">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditingAiCard(activeCard);
                                }}
                                aria-label="Editar flashcard de IA"
                                className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/10 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </AccessibleTooltip>
                            <AccessibleTooltip content="Excluir flashcard de IA" side="top">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteSingleAiCard(activeCard.id);
                                }}
                                aria-label="Excluir flashcard de IA"
                                className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </AccessibleTooltip>
                          </>
                        )}
                        <span className="font-mono uppercase tracking-wider text-[10px] text-[var(--cg-ink-muted)]">
                          {flipped ? 'Verso · Resposta' : 'Frente · Pergunta'}
                        </span>
                      </div>
                    </div>

                    <div className="my-5 text-center px-2 space-y-3">
                      {!flipped ? (
                        <>
                          <div className="text-lg sm:text-xl font-semibold text-[var(--cg-ink)] leading-snug">
                            {activeCard.front}
                          </div>
                          {activeCard.hint && (
                            <div className="pt-1">
                              {showHint ? (
                                <p className="inline-block px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200">
                                  Dica: {activeCard.hint}
                                </p>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowHint(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-amber-300 transition-colors cursor-pointer"
                                >
                                  <Lightbulb className="w-3 h-3" />
                                  <span>Ver dica</span>
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="text-sm sm:text-base text-[var(--cg-ink)] whitespace-pre-line leading-relaxed">
                          {activeCard.back}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[var(--cg-ink-muted)]">
                      <span className="truncate">Fonte: {activeCard.sourceTitle}</span>
                      <span className="inline-flex items-center gap-1 shrink-0 text-[var(--cg-accent-text)]">
                        <RotateCw className="w-3 h-3" />
                        <span>{flipped ? 'Ver frente' : 'Virar carta'}</span>
                      </span>
                    </div>
                  </div>
                  )}

                  {/* Action Controls */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => markCard('review')}
                      className="py-2.5 px-4 rounded-xl border border-amber-400/35 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Revisar
                    </button>
                    <button
                      type="button"
                      onClick={() => markCard('remembered')}
                      className="py-2.5 px-4 rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Lembrei
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {subTab === 'horarios' && (
              <TimetableView
                data={data}
                onUpdateData={onUpdateData}
                onOpenProfessor={(profId) => {
                  onSelectProfessorId(profId);
                  onSelectSubTab('professores');
                }}
                onCreateStudyDocForSubject={(subject, profId) => {
                  onCreateStudyDocForSubject(subject, profId);
                  onSelectSubTab('materiais');
                }}
                externalCreateTrigger={externalCreateTrigger}
              />
            )}

            {subTab === 'professores' && (
              <ProfessorsView
                data={data}
                selectedId={activeProfessorId}
                onSelectId={onSelectProfessorId}
                onUpdateData={onUpdateData}
                onOpenStudyDoc={(docId) => {
                  onSelectStudyDocId(docId);
                  onSelectSubTab('materiais');
                }}
                onCreateStudyDocForProfessor={(prof) => {
                  onCreateStudyDocForProfessor(prof);
                  onSelectSubTab('materiais');
                }}
                onOpenTimetable={() => onSelectSubTab('horarios')}
                onOpenCalendar={onOpenCalendar}
                externalCreateTrigger={externalCreateTrigger}
              />
            )}

            {subTab === 'materiais' && (
              <StudyGalleryView
                data={data}
                activeDocId={activeStudyDocId}
                onSelectDocId={onSelectStudyDocId}
                onUpdateData={onUpdateData}
                onOpenProfessor={(profId) => {
                  onSelectProfessorId(profId);
                  onSelectSubTab('professores');
                }}
                externalCreateTrigger={externalCreateTrigger}
              />
            )}

            {subTab === 'lousa' && (
              <BlackboardGalleryView
                data={data}
                onUpdateData={onUpdateData}
                onNotify={onNotify}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
