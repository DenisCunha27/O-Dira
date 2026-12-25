import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  FileText,
  Network,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Target,
  Timer,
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
import {
  LITERARY_MODES,
  type PrimaryLiteraryModeId,
} from '../../core/registry/moduleModesRegistry';
import { useCustomization } from '../../core/contexts/CustomizationProvider';
import { ModuleFormatConverterButton } from '../../shared/components/ModuleFormatConverter';
import { AccessibleTooltip } from '../../shared/ui';
import {
  UniverseCrestSvg,
  type UniverseIdentityConfig,
} from './modes/worldbuilding/UniverseIdentityModal';
import {
  computeDailyWritingProgress,
  computeManuscriptTotalWords,
  countNoteWords,
} from './literaryStudioHelpers';
import { todayIsoDate } from '../../shared/utils/vaultLogic';

interface LiteraryHomeViewProps {
  universe: Universe;
  universeIdentity: UniverseIdentityConfig;
  notes: VaultNote[];
  avatars: CharacterAvatar[];
  events: TimelineEvent[];
  maps: WorldMap[];
  bibleEntries: WorldBibleEntry[];
  conlangDictionaries: ConlangDictionary[];
  libraryData: LibraryWorkspaceData;
  quickNotesCount?: number;
  dailyWordGoalDefault?: number;
  onSelectTool: (tool: LiterarySubTool) => void;
  onOpenNote: (noteId: string) => void;
  onCreateDocument: () => void;
  onOpenGraph: () => void;
  onOpenHealth: () => void;
  onOpenIdentity: () => void;
}

const STUDIO_MODES = LITERARY_MODES.filter(
  (m): m is (typeof LITERARY_MODES)[number] & { id: Exclude<PrimaryLiteraryModeId, 'inicio'> } =>
    m.id !== 'inicio'
);

export function LiteraryHomeView({
  universe,
  universeIdentity,
  notes,
  avatars,
  events,
  maps,
  bibleEntries,
  conlangDictionaries,
  libraryData,
  quickNotesCount = 0,
  dailyWordGoalDefault = 1000,
  onSelectTool,
  onOpenNote,
  onCreateDocument,
  onOpenGraph,
  onOpenHealth,
  onOpenIdentity,
}: LiteraryHomeViewProps) {
  const customization = useCustomization();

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

  const recentDocs = useMemo(() => docs.slice(0, 4), [docs]);
  const totalWords = useMemo(() => computeManuscriptTotalWords(notes), [notes]);
  const dictWordsCount = useMemo(
    () => conlangDictionaries.reduce((acc, d) => acc + d.entries.length, 0),
    [conlangDictionaries]
  );
  const ideasCount = quickNotesCount + (libraryData.mindMaps?.length || 0);

  // Daily Writing Goal & Baseline persisted per universe + day
  const goalStorageKey = `odira_lit_goal_${universe.id}`;
  const todayKey = `odira_lit_baseline_${universe.id}_${todayIsoDate()}`;

  const [dailyGoal, setDailyGoal] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(goalStorageKey));
      if (Number.isFinite(saved) && saved >= 50) return saved;
    } catch {
      // ignore
    }
    return dailyWordGoalDefault;
  });
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(dailyGoal));

  const [dayBaseline, setDayBaseline] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(todayKey);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
      localStorage.setItem(todayKey, String(totalWords));
      return totalWords;
    } catch {
      return totalWords;
    }
  });

  useEffect(() => {
    if (totalWords < dayBaseline) {
      setDayBaseline(totalWords);
      try {
        localStorage.setItem(todayKey, String(totalWords));
      } catch {
        // ignore
      }
    }
  }, [totalWords, dayBaseline, todayKey]);

  const progress = useMemo(
    () => computeDailyWritingProgress(totalWords, dayBaseline, dailyGoal),
    [totalWords, dayBaseline, dailyGoal]
  );

  const commitGoal = () => {
    const parsed = Math.max(50, Math.min(50000, Math.round(Number(goalDraft) || dailyGoal)));
    setDailyGoal(parsed);
    setGoalDraft(String(parsed));
    setEditingGoal(false);
    try {
      localStorage.setItem(goalStorageKey, String(parsed));
    } catch {
      // ignore
    }
  };

  // Compact Writing Sprint Timer (15m / 25m)
  const [sprintPresetMin, setSprintPresetMin] = useState<15 | 25>(15);
  const [sprintSecondsLeft, setSprintSecondsLeft] = useState<number>(15 * 60);
  const [sprintRunning, setSprintRunning] = useState(false);

  useEffect(() => {
    if (!sprintRunning) return;
    const id = window.setInterval(() => {
      setSprintSecondsLeft((prev) => {
        if (prev <= 1) {
          setSprintRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sprintRunning]);

  const selectSprintPreset = (mins: 15 | 25) => {
    setSprintRunning(false);
    setSprintPresetMin(mins);
    setSprintSecondsLeft(mins * 60);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const modeCounts: Record<Exclude<PrimaryLiteraryModeId, 'inicio'>, number> = {
    documentos: docs.length,
    biblia: bibleEntries.length,
    personagens: characters.length,
    cronologia: events.length,
    mapas: maps.length,
    dicionario: dictWordsCount,
    ideias: ideasCount,
  };

  const orderedModes = customization
    ? customization.orderItems('literary_studio_modes_v2', STUDIO_MODES, (m) => m.id)
    : STUDIO_MODES;

  const docConverterSources = useMemo(
    () =>
      docs.slice(0, 30).map((d) => ({
        id: d.id,
        title: d.title,
        content: d.blocks.map((b) => b.content).filter(Boolean).join('\n\n'),
      })),
    [docs]
  );

  const renderModePreview = (modeId: Exclude<PrimaryLiteraryModeId, 'inicio'>) => {
    if (modeId === 'documentos' && recentDocs[0]) {
      return (
        <div className="space-y-1 text-left w-full">
          <div className="text-xs font-editorial font-semibold text-[var(--text-primary)] truncate">
            {recentDocs[0].title}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
            {recentDocs[0].summary ||
              recentDocs[0].blocks.find((b) => b.content?.trim())?.content ||
              'Continue seu manuscrito...'}
          </p>
        </div>
      );
    }
    if (modeId === 'personagens' && characters.length > 0) {
      return (
        <div className="flex items-center gap-2">
          {characters.slice(0, 3).map((ch) => {
            const av = avatars.find((a) => a.id === ch.avatarId) || null;
            const imgSrc = ch.customAvatarUrl || ch.coverImage || av?.previewDataUrl;
            return (
              <div
                key={ch.id}
                className="w-10 h-10 rounded-xl border border-[var(--wb-accent-ring)] bg-[var(--bg-surface)] overflow-hidden flex items-center justify-center shrink-0"
              >
                {imgSrc ? (
                  <img src={imgSrc} alt={ch.title} className="w-full h-full object-cover object-top" />
                ) : (
                  <span className="text-xs font-bold text-[var(--accent-primary)]">
                    {(ch.title || 'P').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      );
    }
    if (modeId === 'biblia' && bibleEntries.length > 0) {
      return (
        <div className="flex flex-wrap gap-1">
          {bibleEntries.slice(0, 3).map((e) => (
            <span
              key={e.id}
              className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] border border-[var(--wb-accent-ring)] truncate max-w-[120px]"
            >
              {e.title}
            </span>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-transparent px-4 py-4 sm:px-6 sm:py-6 md:px-8 md:py-7 pb-24 odira-scroll">
      <div className="max-w-6xl mx-auto space-y-5 sm:space-y-6 odira-view-enter">
        {/* Editorial Universe Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-transparent">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[var(--wb-accent-soft)] border border-[var(--wb-accent-ring)] text-[var(--accent-primary)] flex items-center justify-center shrink-0 shadow-sm">
              <UniverseCrestSvg crest={universeIdentity.crest} className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="font-editorial text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] truncate">
                {universe.name}
              </h1>
              <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                {universeIdentity.motto || universe.tagline || (
                  <span className="font-mono tabular-nums">
                    {docs.length} manuscritos · {totalWords.toLocaleString('pt-BR')} palavras ·{' '}
                    {bibleEntries.length} verbetes
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <AccessibleTooltip content="Teia Geral do Universo (Grafo)" side="bottom">
              <button
                type="button"
                onClick={onOpenGraph}
                aria-label="Abrir Teia Geral do Universo"
                className="w-9 h-9 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)] inline-flex items-center justify-center transition cursor-pointer"
              >
                <Network className="w-4 h-4" />
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Saúde do Universo" side="bottom">
              <button
                type="button"
                onClick={onOpenHealth}
                aria-label="Abrir Saúde do Universo"
                className="w-9 h-9 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)] inline-flex items-center justify-center transition cursor-pointer"
              >
                <Activity className="w-4 h-4" />
              </button>
            </AccessibleTooltip>

            <AccessibleTooltip content="Identidade visual do universo (brasão, acento e capa)" side="bottom">
              <button
                type="button"
                onClick={onOpenIdentity}
                aria-label="Personalizar identidade do universo"
                className="w-9 h-9 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--wb-accent-ring)] inline-flex items-center justify-center transition cursor-pointer"
              >
                <Palette className="w-4 h-4" />
              </button>
            </AccessibleTooltip>

            <div className="hidden sm:block">
              <ModuleFormatConverterButton
                domain="document"
                accentHex="#F59E0B"
                existingDocs={docConverterSources}
              />
            </div>

            <AccessibleTooltip content="Criar novo capítulo ou manuscrito" side="bottom">
              <button
                type="button"
                onClick={onCreateDocument}
                aria-label="Criar novo manuscrito"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" strokeWidth={2.2} />
                <span>Manuscrito</span>
              </button>
            </AccessibleTooltip>
          </div>
        </header>

        {/* Writing Goal & Sprint Card */}
        <section className="wb-surface-card rounded-2xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4 items-center">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Meta Diária de Escrita
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                <span className="font-semibold text-[var(--text-primary)]">
                  +{progress.wordsToday.toLocaleString('pt-BR')}
                </span>
                <span className="text-[var(--text-secondary)]">/</span>
                {editingGoal ? (
                  <input
                    type="number"
                    min={50}
                    max={50000}
                    autoFocus
                    value={goalDraft}
                    aria-label="Meta diária de palavras"
                    onChange={(e) => setGoalDraft(e.target.value)}
                    onBlur={commitGoal}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitGoal();
                      if (e.key === 'Escape') {
                        setGoalDraft(String(dailyGoal));
                        setEditingGoal(false);
                      }
                    }}
                    className="wb-input-tonal w-20 px-2 py-0.5 text-xs font-mono rounded-lg"
                  />
                ) : (
                  <AccessibleTooltip content="Editar meta diária de palavras" side="top">
                    <button
                      type="button"
                      onClick={() => {
                        setGoalDraft(String(dailyGoal));
                        setEditingGoal(true);
                      }}
                      aria-label="Editar meta diária de palavras"
                      className="text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      {progress.dailyGoal.toLocaleString('pt-BR')} pal.
                    </button>
                  </AccessibleTooltip>
                )}
                <span className="text-[11px] text-[var(--text-secondary)]">
                  ({progress.percent}%)
                </span>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-[var(--bg-app)] overflow-hidden border border-[var(--wb-border-hairline)]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                style={{ width: `${Math.max(progress.wordsToday > 0 ? 3 : 0, progress.percent)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
              <span>Total no universo: {totalWords.toLocaleString('pt-BR')} palavras</span>
              <span>
                {progress.reached
                  ? 'Meta diária concluída!'
                  : `Faltam ${progress.remaining.toLocaleString('pt-BR')} palavras`}
              </span>
            </div>
          </div>

          {/* Sprint Timer */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--bg-app)]/70 border border-[var(--wb-border-hairline)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <Timer className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <div>
                <div className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)] leading-none">
                  {formatTimer(sprintSecondsLeft)}
                </div>
                <div className="flex items-center gap-1 mt-1">
                  {([15, 25] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => selectSprintPreset(m)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums transition cursor-pointer ${
                        sprintPresetMin === m
                          ? 'bg-[var(--wb-accent-soft)] text-[var(--accent-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <AccessibleTooltip content={sprintRunning ? 'Pausar sprint' : 'Iniciar sprint de escrita'} side="top">
                <button
                  type="button"
                  onClick={() => {
                    if (sprintSecondsLeft === 0) setSprintSecondsLeft(sprintPresetMin * 60);
                    setSprintRunning((r) => !r);
                  }}
                  aria-label={sprintRunning ? 'Pausar sprint de escrita' : 'Iniciar sprint de escrita'}
                  className="w-8 h-8 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:brightness-110 inline-flex items-center justify-center transition cursor-pointer"
                >
                  {sprintRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
              </AccessibleTooltip>
              <AccessibleTooltip content="Reiniciar temporizador" side="top">
                <button
                  type="button"
                  onClick={() => {
                    setSprintRunning(false);
                    setSprintSecondsLeft(sprintPresetMin * 60);
                  }}
                  aria-label="Reiniciar temporizador de sprint"
                  className="w-8 h-8 rounded-lg border border-[var(--wb-border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </AccessibleTooltip>
            </div>
          </div>
        </section>

        {/* 7 First-Class Literary Modes Grid (from LITERARY_MODES registry) */}
        <section
          aria-label="Ferramentas do Estúdio Literário"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3"
        >
          {orderedModes.map((mode) => {
            const Icon = mode.icon;
            const count = modeCounts[mode.id];
            const preview = renderModePreview(mode.id);
            const accent = mode.accent || '#F59E0B';
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelectTool(mode.id)}
                aria-label={`Abrir ${mode.label}`}
                className="wb-surface-card wb-surface-card-interactive group rounded-2xl p-3.5 text-left flex flex-col justify-between gap-3 cursor-pointer min-h-[118px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-[var(--wb-border-hairline)]"
                    style={{ backgroundColor: `${accent}18`, color: accent }}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.85} />
                  </span>
                  <span className="font-mono text-xs tabular-nums px-2 py-0.5 rounded-full bg-[var(--bg-app)] border border-[var(--wb-border-hairline)] text-[var(--text-secondary)]">
                    {count}
                  </span>
                </div>

                {preview ? (
                  <div className="hidden sm:flex items-center min-h-[40px]">{preview}</div>
                ) : null}

                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)] transition-colors truncate">
                    {mode.label}
                  </div>
                  {mode.desc && (
                    <div className="hidden sm:block text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                      {mode.desc}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </section>

        {/* Continue Writing — Recent Manuscripts */}
        {recentDocs.length > 0 && (
          <section className="wb-surface-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Continuar Escrevendo
              </h2>
              <button
                type="button"
                onClick={() => onSelectTool('documentos')}
                className="text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                Abrir Manuscrito
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recentDocs.map((doc) => {
                const words = countNoteWords(doc);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenNote(doc.id)}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--wb-border-hairline)] bg-[var(--bg-app)]/60 hover:border-[var(--wb-accent-ring)] text-left transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {doc.title || 'Sem título'}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {doc.summary || `${words} palavras · ${doc.properties.status || 'rascunho'}`}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--text-secondary)] shrink-0">
                      {words} pal.
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
