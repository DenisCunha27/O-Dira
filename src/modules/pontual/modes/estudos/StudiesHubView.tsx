import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Lightbulb,
  Loader2,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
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
import { generateAiJson, generateAiText, useAiAvailability } from '../../../../services/aiService';
import { parseAiFlashcardsJson } from '../../../../shared/utils/aiJsonLogic';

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
type AiDeckSourceMode = 'assunto' | 'texto' | 'material';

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
  const { available: aiAvailable } = useAiAvailability();
  const [flashcardsMode, setFlashcardsMode] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [onlyReviewMode, setOnlyReviewMode] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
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
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiSourceMode, setAiSourceMode] = useState<AiDeckSourceMode>('assunto');
  const [aiSubject, setAiSubject] = useState('');
  const [aiInputText, setAiInputText] = useState('');
  const [aiSelectedSourceId, setAiSelectedSourceId] = useState('');
  const [aiCardCount, setAiCardCount] = useState(8);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Quick AI Tutor for missed flashcard
  const [missedCard, setMissedCard] = useState<GeneratedFlashcard | null>(null);
  const [tutorText, setTutorText] = useState<string | null>(null);
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);

  const materialOptions = useMemo(() => {
    const docs = data.studyDocs.map((d) => ({
      id: `doc:${d.id}`,
      label: `Material · ${d.title} (${d.subject || 'Geral'})`,
      subject: d.subject || 'Estudos',
      title: d.title,
      content: [
        d.summary,
        ...(d.blocks || []).map((b) => b.content || ''),
      ]
        .filter(Boolean)
        .join('\n')
        .trim(),
    }));
    const boards = (data.blackboardPhotos || []).map((b) => ({
      id: `board:${b.id}`,
      label: `Lousa · ${b.title || b.caption || b.subject || 'Foto'}`,
      subject: b.subject || 'Lousa',
      title: b.title || b.caption || 'Lousa',
      content: [b.title, b.caption, b.notes].filter(Boolean).join('\n').trim(),
    }));
    return [...docs, ...boards];
  }, [data.blackboardPhotos, data.studyDocs]);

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

    if (status === 'review') {
      setMissedCard(activeCard);
      setTutorText(null);
      setTutorError(null);
    } else {
      setMissedCard(null);
      setTutorText(null);
      setTutorError(null);
    }
    setFlipped(false);
    setShowHint(false);
    setCardIndex((prev) => getNextCardIndexAfterMark(prev, status, onlyReviewMode));
  };

  const resetSession = (reviewOnly = false) => {
    setOnlyReviewMode(reviewOnly);
    setCardIndex(0);
    setFlipped(false);
    setShowHint(false);
    setMissedCard(null);
    setTutorText(null);
    setTutorError(null);
    if (!reviewOnly) {
      onUpdateData((prev) => ({
        ...prev,
        flashcardReviews: {},
      }));
    }
  };

  const markCardRef = useRef(markCard);
  markCardRef.current = markCard;
  const activeCardHasHintRef = useRef(false);
  activeCardHasHintRef.current = Boolean(activeCard?.hint);

  useEffect(() => {
    if (!flashcardsMode || aiModalOpen || !activeCard) return;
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
  }, [flashcardsMode, aiModalOpen, activeCard?.id]);

  const handleExplainMissed = async () => {
    if (!missedCard || !aiAvailable || tutorLoading) return;
    setTutorLoading(true);
    setTutorError(null);
    try {
      const res = await generateAiText({
        systemPrompt:
          'Você é um tutor didático conciso em português. Responda em no máximo 3 linhas curtas e diretas, sem markdown pesado.',
        prompt: `Matéria: ${missedCard.subject}\nPergunta do flashcard: ${missedCard.front}\nResposta correta: ${missedCard.back}\nExplique de forma clara e direta (máximo 3 linhas) por que essa resposta está correta e como memorizar.`,
        temperature: 0.4,
        maxOutputTokens: 220,
      });
      setTutorText(res.text);
    } catch (err) {
      setTutorError(err instanceof Error ? err.message : 'Não foi possível gerar a explicação.');
    } finally {
      setTutorLoading(false);
    }
  };

  const handleGenerateAiDeck = async () => {
    if (!aiAvailable || aiGenerating) return;
    setAiError(null);

    const count = Math.max(5, Math.min(20, Math.round(aiCardCount)));
    let subject = aiSubject.trim() || 'Estudos';
    let sourceTitle = 'IA · Assunto';
    let referenceBody = aiInputText.trim();

    if (aiSourceMode === 'material') {
      const picked = materialOptions.find((m) => m.id === aiSelectedSourceId) || materialOptions[0];
      if (!picked || !picked.content) {
        setAiError('Selecione um material ou anote conteúdo na Lousa/Estudos antes de gerar.');
        return;
      }
      subject = aiSubject.trim() || picked.subject;
      sourceTitle = `IA · ${picked.title}`;
      referenceBody = picked.content.slice(0, 7000);
    } else if (aiSourceMode === 'texto') {
      if (referenceBody.length < 12) {
        setAiError('Cole um texto ou resumo com pelo menos 12 caracteres.');
        return;
      }
      sourceTitle = 'IA · Texto colado';
    } else {
      if (referenceBody.length < 3) {
        setAiError('Informe o assunto para gerar o baralho.');
        return;
      }
      sourceTitle = `IA · ${referenceBody.slice(0, 32)}`;
    }

    setAiGenerating(true);
    try {
      const prompt =
        aiSourceMode === 'assunto'
          ? `Crie exatamente ${count} flashcards de estudo em português sobre o assunto: "${referenceBody}" (Matéria: ${subject}).`
          : `Com base no conteúdo abaixo (Matéria: ${subject}), crie exatamente ${count} flashcards de estudo em português cobrindo os conceitos principais:\n\n${referenceBody}`;

      const { data: parsedCards } = await generateAiJson(
        {
          systemPrompt:
            'Responda APENAS com JSON válido no formato {"cards":[{"front":"pergunta objetiva","back":"resposta clara","hint":"dica curta sem entregar a resposta"}]}. Sem texto extra fora do JSON.',
          prompt,
          temperature: 0.45,
          maxOutputTokens: 2400,
        },
        (raw) => parseAiFlashcardsJson(raw, subject, sourceTitle, count)
      );

      if (parsedCards.length === 0) {
        setAiError('A IA não retornou cartas válidas. Tente detalhar um pouco mais o tema.');
        return;
      }

      const stamped: GeneratedFlashcard[] = parsedCards.map((c, idx) => ({
        ...c,
        id: `ai_${Date.now()}_${idx}`,
        isAi: true,
      }));

      setAiCards((prev) => [...stamped, ...prev]);
      setSubjectFilter(subject);
      setOnlyReviewMode(false);
      setCardIndex(0);
      setFlipped(false);
      setShowHint(false);
      setAiModalOpen(false);
      setAiInputText('');
      onNotify?.(`${stamped.length} flashcards gerados em "${subject}"!`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erro ao gerar baralho com IA.');
    } finally {
      setAiGenerating(false);
    }
  };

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
                  content="Gerados automaticamente dos seus materiais ou em 1 clique com IA."
                  side="right"
                >
                  <h2 tabIndex={0} className="text-base font-semibold text-[var(--cg-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cg-accent)] rounded">
                    Revisão Rápida · Flashcards
                  </h2>
                </AccessibleTooltip>
                <div className="flex flex-wrap items-center gap-2">
                  <AccessibleTooltip
                    content={
                      aiAvailable
                        ? 'Gerar baralho (5 a 20 cartas) em 1 clique com IA'
                        : 'Configure GEMINI_API_KEY no servidor para gerar baralhos com IA'
                    }
                    side="top"
                  >
                    <button
                      type="button"
                      disabled={!aiAvailable}
                      onClick={() => {
                        setAiError(null);
                        if (!aiSelectedSourceId && materialOptions[0]) {
                          setAiSelectedSourceId(materialOptions[0].id);
                        }
                        setAiModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer transition-colors"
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
                    {aiAvailable && (
                      <button
                        type="button"
                        onClick={() => setAiModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--cg-accent)] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Gerar com IA</span>
                      </button>
                    )}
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
                  {/* Flip Card */}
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
                      <span className="font-mono uppercase tracking-wider text-[10px] text-[var(--cg-ink-muted)]">
                        {flipped ? 'Verso · Resposta' : 'Frente · Pergunta'}
                      </span>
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

              {/* Quick Tutor Strip on Review Miss */}
              {missedCard && aiAvailable && (
                <div className="p-3 rounded-xl bg-[var(--cg-surface)] border border-amber-400/35 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-amber-200 truncate">
                      Errou: <strong className="text-[var(--cg-ink)]">{missedCard.front}</strong>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <AccessibleTooltip
                        content="Abrir explicação rápida (máx. 3 linhas) do porquê da resposta correta"
                        side="top"
                      >
                        <button
                          type="button"
                          disabled={tutorLoading}
                          onClick={handleExplainMissed}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-semibold text-amber-200 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {tutorLoading ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>Explicar</span>
                        </button>
                      </AccessibleTooltip>
                      <button
                        type="button"
                        onClick={() => {
                          setMissedCard(null);
                          setTutorText(null);
                          setTutorError(null);
                        }}
                        aria-label="Fechar tutor"
                        className="p-1 rounded text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {tutorText && (
                    <p className="text-xs text-[var(--cg-ink)] leading-relaxed border-t border-[var(--cg-border)] pt-2 whitespace-pre-line">
                      {tutorText}
                    </p>
                  )}
                  {tutorError && (
                    <p className="text-xs text-rose-300 border-t border-[var(--cg-border)] pt-2">
                      {tutorError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* 1-Click AI Deck Generator Modal */}
            {aiModalOpen && (
              <div
                onClick={() => !aiGenerating && setAiModalOpen(false)}
                className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] p-5 space-y-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--cg-ink)]">
                      <Sparkles className="w-4 h-4 text-[var(--cg-accent-text)]" />
                      <span>Gerar Flashcards com IA</span>
                    </div>
                    <button
                      type="button"
                      disabled={aiGenerating}
                      onClick={() => setAiModalOpen(false)}
                      aria-label="Fechar"
                      className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['assunto', 'Assunto'],
                        ['texto', 'Colar Texto'],
                        ['material', 'Material / Lousa'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAiSourceMode(id)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          aiSourceMode === id
                            ? 'bg-[var(--cg-accent-soft)] border-[var(--cg-accent)] text-[var(--cg-accent-text)]'
                            : 'bg-[var(--cg-bg)] border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="sm:col-span-2 space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)] block">Matéria</span>
                      <input
                        type="text"
                        value={aiSubject}
                        onChange={(e) => setAiSubject(e.target.value)}
                        placeholder="Ex: Biologia, História..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] text-xs"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)] block">
                        Cartas ({aiCardCount})
                      </span>
                      <input
                        type="range"
                        min={5}
                        max={20}
                        value={aiCardCount}
                        onChange={(e) => setAiCardCount(Number(e.target.value))}
                        className="w-full accent-[var(--cg-accent)] mt-1.5"
                      />
                    </label>
                  </div>

                  {aiSourceMode === 'material' ? (
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)] block">Material ou Lousa</span>
                      <select
                        value={aiSelectedSourceId}
                        onChange={(e) => setAiSelectedSourceId(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] text-xs"
                      >
                        {materialOptions.length === 0 ? (
                          <option value="">Nenhum material ou lousa salvo</option>
                        ) : (
                          materialOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))
                        )}
                      </select>
                    </label>
                  ) : (
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--cg-ink-muted)] block">
                        {aiSourceMode === 'assunto' ? 'Assunto / Tópico' : 'Conteúdo para transformar'}
                      </span>
                      <textarea
                        rows={aiSourceMode === 'texto' ? 5 : 2}
                        value={aiInputText}
                        onChange={(e) => setAiInputText(e.target.value)}
                        placeholder={
                          aiSourceMode === 'assunto'
                            ? 'Ex: Fotossíntese e ciclo de Calvin'
                            : 'Cole aqui seus apontamentos ou resumo...'
                        }
                        className="w-full px-2.5 py-2 rounded-lg bg-[var(--cg-bg)] border border-[var(--cg-border)] text-[var(--cg-ink)] text-xs resize-none"
                      />
                    </label>
                  )}

                  {aiError && <p className="text-xs text-rose-300">{aiError}</p>}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={aiGenerating}
                      onClick={() => setAiModalOpen(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={aiGenerating || !aiAvailable}
                      onClick={handleGenerateAiDeck}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] text-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {aiGenerating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{aiGenerating ? 'Gerando...' : `Gerar ${aiCardCount} cartas`}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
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
