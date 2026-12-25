import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  ListChecks,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CalendarTodo,
  CalendarTodoSubtask,
  CalendarWorkspaceData,
} from '../../../../core/types/vault';
import { formatDateShortPt, shiftIsoDate, toIsoDate } from '../../../../shared/utils/calendarLogic';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { useContextMenu } from '../../../../shared/ui/ContextMenu';

type FilterMode = 'abertas' | 'hoje' | 'atrasados' | 'sem_prazo' | 'todas' | 'feitas';
type SortMode = 'recente' | 'data' | 'prioridade' | 'materia';
type PomodoroPhase = 'work' | 'break';

const POMODORO_WORK_SECONDS = 25 * 60;
const POMODORO_BREAK_SECONDS = 5 * 60;

const PRIORITY_META: Record<
  CalendarTodo['priority'],
  { label: string; color: string; accentBorder: string; rank: number }
> = {
  alta: { label: 'Alta', color: '#EF4444', accentBorder: 'border-l-rose-500/80', rank: 0 },
  media: { label: 'Média', color: '#F59E0B', accentBorder: 'border-l-amber-400/75', rank: 1 },
  baixa: { label: 'Baixa', color: '#64748B', accentBorder: 'border-l-slate-500/40', rank: 2 },
};

function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mm = Math.floor(clamped / 60);
  const ss = clamped % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function playPomodoroChime(phase: PomodoroPhase): void {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const now = ctx.currentTime;
    const notes = phase === 'work' ? [523.25, 659.25, 783.99] : [659.25, 523.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.45);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Web Audio unavailable or blocked by browser policy
  }
}

interface CalendarTodosViewProps {
  data: CalendarWorkspaceData;
  onUpdateData: (updater: (prev: CalendarWorkspaceData) => CalendarWorkspaceData) => void;
  onOpenProfessor: (profId: string) => void;
}

export function CalendarTodosView({
  data,
  onUpdateData,
  onOpenProfessor,
}: CalendarTodosViewProps) {
  const { openMenu } = useContextMenu();
  const inputRef = useRef<HTMLInputElement>(null);
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  const [text, setText] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<CalendarTodo['priority']>('media');
  const [subject, setSubject] = useState('');
  const [profId, setProfId] = useState('');
  const [showOnCalendar, setShowOnCalendar] = useState(true);
  const [showExtraFields, setShowExtraFields] = useState(false);

  const [filter, setFilter] = useState<FilterMode>('abertas');
  const [sort, setSort] = useState<SortMode>('prioridade');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  // Collapsible subtasks state
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  // Integrated Pomodoro Timer (25 / 5 min)
  const [pomoPhase, setPomoPhase] = useState<PomodoroPhase>('work');
  const [pomoSeconds, setPomoSeconds] = useState(POMODORO_WORK_SECONDS);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [linkedTodoId, setLinkedTodoId] = useState<string>('');
  const [pomoBanner, setPomoBanner] = useState<string | null>(null);

  const onUpdateDataRef = useRef(onUpdateData);
  onUpdateDataRef.current = onUpdateData;

  const pendingTodos = useMemo(
    () => data.todos.filter((t) => !t.checked),
    [data.todos]
  );

  useEffect(() => {
    if (linkedTodoId && !pendingTodos.some((t) => t.id === linkedTodoId)) {
      setLinkedTodoId('');
    }
  }, [linkedTodoId, pendingTodos]);

  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning]);

  // Handle Pomodoro completion cleanly outside state updater (StrictMode-safe, never double-counts)
  useEffect(() => {
    if (!pomoRunning || pomoSeconds > 0) return;
    playPomodoroChime(pomoPhase);
    setPomoRunning(false);
    if (pomoPhase === 'work') {
      if (linkedTodoId) {
        const nowIso = new Date().toISOString();
        onUpdateDataRef.current((state) => ({
          ...state,
          todos: state.todos.map((t) =>
            t.id === linkedTodoId
              ? {
                  ...t,
                  pomodoroSessions: (t.pomodoroSessions || 0) + 1,
                  updatedAt: nowIso,
                }
              : t
          ),
        }));
      }
      setPomoBanner(
        linkedTodoId
          ? 'Sessão concluída! +1 Pomodoro registrado.'
          : 'Sessão de foco concluída! Hora de pausar 5 min.'
      );
      setPomoPhase('break');
      setPomoSeconds(POMODORO_BREAK_SECONDS);
    } else {
      setPomoBanner('Pausa encerrada! Pronto para focar novamente.');
      setPomoPhase('work');
      setPomoSeconds(POMODORO_WORK_SECONDS);
    }
  }, [pomoRunning, pomoSeconds, pomoPhase, linkedTodoId]);

  useEffect(() => {
    if (!pomoBanner) return;
    const timer = window.setTimeout(() => setPomoBanner(null), 5000);
    return () => window.clearTimeout(timer);
  }, [pomoBanner]);

  const switchPomodoroPhase = (phase: PomodoroPhase) => {
    setPomoRunning(false);
    setPomoPhase(phase);
    setPomoSeconds(phase === 'work' ? POMODORO_WORK_SECONDS : POMODORO_BREAK_SECONDS);
  };

  const resetPomodoro = () => {
    setPomoRunning(false);
    setPomoSeconds(pomoPhase === 'work' ? POMODORO_WORK_SECONDS : POMODORO_BREAK_SECONDS);
  };

  const profMap = useMemo(
    () => new Map(data.professors.map((p) => [p.id, p])),
    [data.professors]
  );

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const t of data.todos) if (t.subject?.trim()) set.add(t.subject.trim());
    for (const c of data.timetable) if (c.subject.trim()) set.add(c.subject.trim());
    for (const p of data.professors) if (p.subject.trim()) set.add(p.subject.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [data.todos, data.timetable, data.professors]);

  const openCount = pendingTodos.length;
  const doneCount = data.todos.length - openCount;
  const todayCount = useMemo(
    () => pendingTodos.filter((t) => t.dueDate === todayIso).length,
    [pendingTodos, todayIso]
  );
  const overdueCount = useMemo(
    () => pendingTodos.filter((t) => Boolean(t.dueDate && t.dueDate < todayIso)).length,
    [pendingTodos, todayIso]
  );
  const noDueDateCount = useMemo(
    () => pendingTodos.filter((t) => !t.dueDate).length,
    [pendingTodos]
  );

  const weeklySummary = useMemo(() => {
    const weekdayShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const days: Array<{ iso: string; label: string; done: number; pomos: number }> = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      const iso = shiftIsoDate(todayIso, offset);
      const d = new Date(`${iso}T12:00:00`);
      days.push({
        iso,
        label: weekdayShort[d.getDay()],
        done: 0,
        pomos: 0,
      });
    }
    const dayMap = new Map(days.map((d) => [d.iso, d]));
    let totalPomos = 0;
    for (const t of data.todos) {
      const pomos = t.pomodoroSessions || 0;
      totalPomos += pomos;
      const refIso = (t.dueDate || t.createdAt.slice(0, 10)).slice(0, 10);
      const bucket = dayMap.get(refIso);
      if (bucket) {
        if (t.checked) bucket.done += 1;
        bucket.pomos += pomos;
      }
    }
    const maxDayActivity = Math.max(1, ...days.map((d) => d.done + d.pomos));
    const completionPct =
      data.todos.length === 0 ? 0 : Math.round((doneCount / data.todos.length) * 100);
    return {
      days,
      totalPomos,
      focusMinutes: totalPomos * 25,
      completionPct,
      maxDayActivity,
    };
  }, [data.todos, doneCount, todayIso]);

  const postponeTodoToTomorrow = (td: CalendarTodo) => {
    const baseIso = td.dueDate && td.dueDate >= todayIso ? td.dueDate : todayIso;
    const tomorrowIso = shiftIsoDate(baseIso, 1);
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === td.id ? { ...t, dueDate: tomorrowIso, updatedAt: nowIso } : t
      ),
    }));
  };

  const visibleTodos = useMemo(() => {
    let list = [...data.todos];
    if (filter === 'abertas') list = list.filter((t) => !t.checked);
    else if (filter === 'feitas') list = list.filter((t) => t.checked);
    else if (filter === 'hoje') list = list.filter((t) => !t.checked && t.dueDate === todayIso);
    else if (filter === 'atrasados') {
      list = list.filter((t) => !t.checked && Boolean(t.dueDate && t.dueDate < todayIso));
    } else if (filter === 'sem_prazo') {
      list = list.filter((t) => !t.checked && !t.dueDate);
    }

    if (subjectFilter) {
      list = list.filter((t) => (t.subject || '') === subjectFilter);
    }

    list.sort((a, b) => {
      if (filter === 'todas' && a.checked !== b.checked) return a.checked ? 1 : -1;
      if (sort === 'prioridade') {
        const diff = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
        if (diff !== 0) return diff;
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      }
      if (sort === 'data') {
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      }
      if (sort === 'materia') {
        return (a.subject || 'zzz').localeCompare(b.subject || 'zzz', 'pt-BR');
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return list;
  }, [data.todos, filter, sort, subjectFilter, todayIso]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    const nowIso = new Date().toISOString();
    const item: CalendarTodo = {
      id: generateId('ctd'),
      text: clean,
      checked: false,
      dueDate: dueDate || undefined,
      priority,
      subject: subject.trim() || undefined,
      professorId: profId || undefined,
      showOnCalendar,
      subtasks: [],
      pomodoroSessions: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({ ...prev, todos: [item, ...prev.todos] }));
    setText('');
  };

  const toggleTodo = (id: string) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === id ? { ...t, checked: !t.checked, updatedAt: nowIso } : t
      ),
    }));
  };

  const deleteTodo = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => t.id !== id),
    }));
  };

  const updateTodo = (id: string, patch: Partial<CalendarTodo>) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: nowIso } : t)),
    }));
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const addSubtask = (todoId: string) => {
    const draft = (subtaskDrafts[todoId] || '').trim();
    if (!draft) return;
    const newSub: CalendarTodoSubtask = {
      id: generateId('sub'),
      text: draft,
      done: false,
    };
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === todoId
          ? { ...t, subtasks: [...(t.subtasks || []), newSub], updatedAt: nowIso }
          : t
      ),
    }));
    setSubtaskDrafts((prev) => ({ ...prev, [todoId]: '' }));
    setExpandedIds((prev) => ({ ...prev, [todoId]: true }));
  };

  const toggleSubtask = (todoId: string, subId: string) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === todoId
          ? {
              ...t,
              subtasks: (t.subtasks || []).map((s) =>
                s.id === subId ? { ...s, done: !s.done } : s
              ),
              updatedAt: nowIso,
            }
          : t
      ),
    }));
  };

  const removeSubtask = (todoId: string, subId: string) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === todoId
          ? {
              ...t,
              subtasks: (t.subtasks || []).filter((s) => s.id !== subId),
              updatedAt: nowIso,
            }
          : t
      ),
    }));
  };

  const clearDone = () => {
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => !t.checked),
    }));
  };

  const cyclePriority = () => {
    setPriority((p) => (p === 'alta' ? 'media' : p === 'media' ? 'baixa' : 'alta'));
  };

  const focusOnTask = (todoId: string) => {
    setLinkedTodoId(todoId);
    if (pomoPhase !== 'work') {
      setPomoPhase('work');
      setPomoSeconds(POMODORO_WORK_SECONDS);
    }
    setPomoRunning(true);
  };

  const pomoTotal = pomoPhase === 'work' ? POMODORO_WORK_SECONDS : POMODORO_BREAK_SECONDS;
  const pomoProgress = Math.max(0, Math.min(1, (pomoTotal - pomoSeconds) / pomoTotal));
  const linkedTodo = pendingTodos.find((t) => t.id === linkedTodoId) || null;
  const ringCircumference = 2 * Math.PI * 20;
  const ringOffset = ringCircumference * (1 - weeklySummary.completionPct / 100);

  return (
    <div className="h-full overflow-y-auto bg-transparent">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-20 space-y-4">
        {/* Clean Transparent Header */}
        <header className="odira-plain-header flex flex-wrap items-center justify-between gap-3 bg-transparent">
          <div className="flex items-baseline gap-3">
            <h1 className="font-editorial text-2xl sm:text-3xl font-extrabold text-[var(--cg-ink)] tracking-tight">
              Afazeres
            </h1>
            <span className="font-mono text-xs tabular-nums text-[var(--cg-ink-muted)]">
              {openCount} abertas · {doneCount} concluídas
            </span>
          </div>

          {doneCount > 0 && (
            <button
              type="button"
              onClick={clearDone}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface)] text-xs text-[var(--cg-ink-muted)] hover:text-rose-400 hover:border-rose-400/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar feitas</span>
            </button>
          )}
        </header>

        {/* Visual Overview + Focus Strip (2-column compact bento) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Left: Completion Ring + Visual Stat Tiles + 7-Day Rhythm */}
          <section
            aria-label="Panorama visual de tarefas"
            className="lg:col-span-7 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] p-4 flex flex-col justify-between gap-3.5"
          >
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3 shrink-0">
                <div className="relative w-14 h-14 flex items-center justify-center">
                  <svg viewBox="0 0 48 48" className="w-14 h-14 -rotate-90" aria-hidden="true">
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      fill="none"
                      stroke="var(--cg-border)"
                      strokeWidth="4"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="20"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <span className="absolute font-mono text-xs font-bold tabular-nums text-[var(--cg-ink)]">
                    {weeklySummary.completionPct}%
                  </span>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[var(--cg-ink)]">Progresso</div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                    {doneCount}/{data.todos.length} feitas
                  </div>
                </div>
              </div>

              <div className="flex-1 grid grid-cols-3 gap-2 min-w-[200px]">
                <button
                  type="button"
                  onClick={() => setFilter((f) => (f === 'hoje' ? 'abertas' : 'hoje'))}
                  className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                    filter === 'hoje'
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                      : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] hover:border-sky-400/35'
                  }`}
                >
                  <div className="font-mono text-base font-bold tabular-nums text-[var(--cg-ink)] leading-none">
                    {todayCount}
                  </div>
                  <div className="text-[11px] text-[var(--cg-ink-muted)] mt-1 flex items-center gap-1">
                    <CalendarDays className="w-3 h-3 text-[#38BDF8]" />
                    <span>Hoje</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFilter((f) => (f === 'atrasados' ? 'abertas' : 'atrasados'))}
                  className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                    filter === 'atrasados'
                      ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                      : overdueCount > 0
                      ? 'bg-rose-500/8 border-rose-400/25 hover:border-rose-400/50'
                      : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] hover:border-rose-400/35'
                  }`}
                >
                  <div
                    className={`font-mono text-base font-bold tabular-nums leading-none ${
                      overdueCount > 0 ? 'text-rose-400' : 'text-[var(--cg-ink)]'
                    }`}
                  >
                    {overdueCount}
                  </div>
                  <div className="text-[11px] text-[var(--cg-ink-muted)] mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 text-rose-400" />
                    <span>Atraso</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFilter((f) => (f === 'sem_prazo' ? 'abertas' : 'sem_prazo'))}
                  className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                    filter === 'sem_prazo'
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                      : 'bg-[var(--cg-surface-soft)] border-[var(--cg-border)] hover:border-sky-400/35'
                  }`}
                >
                  <div className="font-mono text-base font-bold tabular-nums text-[var(--cg-ink)] leading-none">
                    {noDueDateCount}
                  </div>
                  <div className="text-[11px] text-[var(--cg-ink-muted)] mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[var(--cg-ink-muted)]" />
                    <span>Sem prazo</span>
                  </div>
                </button>
              </div>
            </div>

            <div className="pt-2.5 border-t border-[var(--cg-border)] flex items-end justify-between gap-3">
              <div className="text-[11px] text-[var(--cg-ink-muted)] font-mono tabular-nums">
                Ritmo semanal · <strong className="text-[#38BDF8]">{weeklySummary.focusMinutes} min</strong> foco ({weeklySummary.totalPomos}×)
              </div>
              <div className="flex items-end gap-1.5 h-8 shrink-0">
                {weeklySummary.days.map((d) => {
                  const total = d.done + d.pomos;
                  const hPct =
                    total === 0
                      ? 18
                      : Math.max(28, Math.round((total / weeklySummary.maxDayActivity) * 100));
                  const isToday = d.iso === todayIso;
                  return (
                    <div
                      key={d.iso}
                      title={`${d.label} (${formatDateShortPt(d.iso)}): ${d.done} feitas · ${d.pomos} Pomodoros`}
                      className="flex flex-col items-center gap-0.5 w-4"
                    >
                      <div className="w-2.5 h-5 rounded-sm bg-white/[0.06] flex items-end overflow-hidden">
                        <div
                          className={`w-full rounded-sm transition-all ${
                            total === 0
                              ? 'bg-white/10'
                              : isToday
                              ? 'bg-[var(--cg-accent)]'
                              : 'bg-[#38BDF8]/70'
                          }`}
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span
                        className={`text-[9px] font-mono leading-none ${
                          isToday ? 'text-[#38BDF8] font-bold' : 'text-[var(--cg-ink-muted)]'
                        }`}
                      >
                        {d.label.slice(0, 1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right: Compact Focus Pomodoro Card */}
          <section
            aria-label="Timer Pomodoro"
            className="lg:col-span-5 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 44 44" className="w-11 h-11 -rotate-90" aria-hidden="true">
                    <circle
                      cx="22"
                      cy="22"
                      r="18"
                      fill="none"
                      stroke="var(--cg-border)"
                      strokeWidth="3"
                    />
                    <circle
                      cx="22"
                      cy="22"
                      r="18"
                      fill="none"
                      stroke={pomoPhase === 'work' ? '#38BDF8' : '#7DD3FC'}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 18}
                      strokeDashoffset={2 * Math.PI * 18 * (1 - pomoProgress)}
                      className="transition-all duration-300"
                    />
                  </svg>
                  {pomoPhase === 'work' ? (
                    <Timer className="w-4 h-4 text-[#38BDF8] absolute" />
                  ) : (
                    <Coffee className="w-4 h-4 text-sky-300 absolute" />
                  )}
                </div>

                <div>
                  <div className="font-mono text-2xl font-bold tabular-nums tracking-tight text-[var(--cg-ink)] leading-none">
                    {formatTimerClock(pomoSeconds)}
                  </div>
                  <div className="text-[11px] text-[var(--cg-ink-muted)] mt-1 truncate max-w-[155px]">
                    {linkedTodo ? (
                      <span className="inline-flex items-center gap-1 text-[var(--cg-ink)]">
                        <Target className="w-3 h-3 text-[#38BDF8] shrink-0" />
                        <span className="truncate">{linkedTodo.text}</span>
                      </span>
                    ) : pomoPhase === 'work' ? (
                      'Bloco de foco (25m)'
                    ) : (
                      'Pausa rápida (5m)'
                    )}
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] shrink-0">
                <button
                  type="button"
                  onClick={() => switchPomodoroPhase('work')}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    pomoPhase === 'work'
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  25m
                </button>
                <button
                  type="button"
                  onClick={() => switchPomodoroPhase('break')}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    pomoPhase === 'break'
                      ? 'bg-sky-400/20 text-sky-300'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                  }`}
                >
                  5m
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={linkedTodoId}
                onChange={(e) => setLinkedTodoId(e.target.value)}
                aria-label="Vincular tarefa ao Pomodoro"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              >
                <option value="">Vincular tarefa...</option>
                {pendingTodos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.text}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setPomoRunning((r) => !r)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer ${
                  pomoRunning
                    ? 'bg-sky-700 hover:bg-sky-600'
                    : 'bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)]'
                }`}
              >
                {pomoRunning ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Focar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={resetPomodoro}
                title="Reiniciar timer"
                aria-label="Reiniciar timer"
                className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] transition-colors shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {pomoBanner && (
              <div className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/25 text-[11px] text-sky-300 flex items-center justify-between gap-2">
                <span className="truncate">{pomoBanner}</span>
                <button
                  type="button"
                  onClick={() => setPomoBanner(null)}
                  aria-label="Fechar aviso"
                  className="p-0.5 hover:text-white shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Clean Single-Row Quick Capture (+ collapsible details) */}
        <form
          onSubmit={handleAdd}
          className="p-3 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] space-y-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Adicionar nova tarefa..."
              aria-label="Nova tarefa"
              className="flex-1 min-w-[200px] px-3 py-2 text-sm rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
            />

            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              title="Prazo"
              aria-label="Data de entrega"
              className="px-2.5 py-2 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
            />

            <button
              type="button"
              onClick={cyclePriority}
              title={`Prioridade: ${PRIORITY_META[priority].label} (clique para alternar)`}
              aria-label={`Prioridade: ${PRIORITY_META[priority].label}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition-colors cursor-pointer"
            >
              <span
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: PRIORITY_META[priority].color }}
              />
              <span>{PRIORITY_META[priority].label}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowExtraFields((v) => !v)}
              aria-expanded={showExtraFields}
              title="Mais detalhes (matéria, professor, agenda)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs rounded-xl border transition-colors cursor-pointer ${
                showExtraFields || subject || profId
                  ? 'border-[var(--cg-accent)]/40 bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                  : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Detalhes</span>
            </button>

            <button
              type="submit"
              disabled={!text.trim()}
              title="Adicionar tarefa"
              aria-label="Adicionar tarefa"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] disabled:opacity-45 transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar</span>
            </button>
          </div>

          {showExtraFields && (
            <div className="pt-2 border-t border-[var(--cg-border)] flex flex-wrap items-center gap-2">
              <input
                type="text"
                list="cal-todo-subjects"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Matéria (opcional)"
                aria-label="Matéria"
                className="w-44 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
              <datalist id="cal-todo-subjects">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>

              {data.professors.length > 0 && (
                <select
                  value={profId}
                  onChange={(e) => setProfId(e.target.value)}
                  aria-label="Professor"
                  className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                >
                  <option value="">Professor —</option>
                  {data.professors.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setShowOnCalendar((v) => !v)}
                aria-pressed={showOnCalendar}
                className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                  showOnCalendar
                    ? 'border-[var(--cg-accent)]/40 bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink-muted)]'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>{showOnCalendar ? 'Mostrar na agenda' : 'Só na lista'}</span>
              </button>
            </div>
          )}
        </form>

        {/* Unified Filter Bar + Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]">
            {(
              [
                { id: 'abertas', label: 'Abertas', count: openCount },
                { id: 'hoje', label: 'Hoje', count: todayCount },
                { id: 'atrasados', label: 'Atraso', count: overdueCount },
                { id: 'sem_prazo', label: 'Sem prazo', count: noDueDateCount },
                { id: 'feitas', label: 'Feitas', count: doneCount },
                { id: 'todas', label: 'Todas', count: data.todos.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                    : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[10px] tabular-nums opacity-70">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {subjects.length > 0 && (
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filtrar por matéria"
                className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
              >
                <option value="">Todas as matérias</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortMode)}
              aria-label="Ordenar"
              className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--cg-surface)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] focus:outline-none focus:border-[var(--cg-accent)]"
            >
              <option value="prioridade">Ordenar: Prioridade</option>
              <option value="data">Ordenar: Prazo</option>
              <option value="materia">Ordenar: Matéria</option>
              <option value="recente">Ordenar: Recentes</option>
            </select>
          </div>
        </div>

        {/* Visual Task List with Priority Left Accent & Subtasks */}
        <div className="odira-surface-card rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
          {visibleTodos.length === 0 ? (
            <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
              <div className="w-10 h-10 rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] flex items-center justify-center mb-3 text-[#38BDF8]">
                <Check className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-[var(--cg-ink)]">
                {filter === 'abertas' ? 'Tudo em dia por aqui' : 'Nenhuma tarefa neste filtro'}
              </p>
              <p className="text-xs text-[var(--cg-ink-muted)] mt-1 max-w-sm">
                {filter !== 'abertas' || subjectFilter
                  ? 'Altere o filtro acima ou adicione uma nova tarefa para começar.'
                  : 'Adicione tarefas com prazo e prioridade para acompanhar seu ritmo.'}
              </p>
              <div className="mt-4 flex items-center gap-2">
                {(filter !== 'abertas' || subjectFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter('abertas');
                      setSubjectFilter('');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-xs font-medium text-[var(--cg-ink)] hover:border-[var(--cg-accent)] cursor-pointer"
                  >
                    Ver tarefas abertas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => inputRef.current?.focus()}
                  className="px-3 py-1.5 rounded-lg bg-[var(--cg-accent)] text-xs font-semibold text-white hover:bg-[var(--cg-accent-hover)] cursor-pointer"
                >
                  Nova tarefa
                </button>
              </div>
            </div>
          ) : (
            visibleTodos.map((td) => {
              const prof = td.professorId ? profMap.get(td.professorId) : undefined;
              const overdue = !td.checked && Boolean(td.dueDate && td.dueDate < todayIso);
              const isEditing = editingId === td.id;
              const subtasks = td.subtasks || [];
              const doneSubCount = subtasks.filter((s) => s.done).length;
              const isExpanded = Boolean(expandedIds[td.id]);
              const isLinkedToPomo = linkedTodoId === td.id;
              const prio = PRIORITY_META[td.priority];

              return (
                <div
                  key={td.id}
                  onContextMenu={(e) =>
                    openMenu(
                      e,
                      [
                        {
                          id: 'td_tog',
                          label: td.checked ? 'Reabrir Tarefa' : 'Concluir Tarefa',
                          icon: <Check className="w-3.5 h-3.5" />,
                          onSelect: () => toggleTodo(td.id),
                        },
                        ...(!td.checked
                          ? [
                              {
                                id: 'td_pomo',
                                label: 'Iniciar Timer Pomodoro',
                                icon: <Timer className="w-3.5 h-3.5" />,
                                onSelect: () => focusOnTask(td.id),
                              },
                              {
                                id: 'td_postpone',
                                label: 'Adiar para Amanhã',
                                icon: <CalendarDays className="w-3.5 h-3.5" />,
                                onSelect: () => postponeTodoToTomorrow(td),
                              },
                            ]
                          : []),
                        {
                          id: 'td_sub',
                          label: isExpanded ? 'Recolher subtarefas' : 'Gerenciar subtarefas',
                          icon: <ListChecks className="w-3.5 h-3.5" />,
                          onSelect: () => toggleExpanded(td.id),
                        },
                        { type: 'divider', id: 'td_d0' },
                        {
                          id: 'td_p_hi',
                          label: 'Prioridade alta',
                          onSelect: () => updateTodo(td.id, { priority: 'alta' }),
                        },
                        {
                          id: 'td_p_md',
                          label: 'Prioridade média',
                          onSelect: () => updateTodo(td.id, { priority: 'media' }),
                        },
                        {
                          id: 'td_p_lo',
                          label: 'Prioridade baixa',
                          onSelect: () => updateTodo(td.id, { priority: 'baixa' }),
                        },
                        {
                          id: 'td_dup',
                          label: 'Duplicar',
                          icon: <Copy className="w-3.5 h-3.5" />,
                          onSelect: () =>
                            onUpdateData((prev) => ({
                              ...prev,
                              todos: [
                                {
                                  ...td,
                                  id: generateId('ctd'),
                                  checked: false,
                                  subtasks: (td.subtasks || []).map((s) => ({
                                    ...s,
                                    id: generateId('sub'),
                                    done: false,
                                  })),
                                  pomodoroSessions: 0,
                                  createdAt: new Date().toISOString(),
                                },
                                ...prev.todos,
                              ],
                            })),
                        },
                        { type: 'divider', id: 'td_d1' },
                        {
                          id: 'td_del',
                          label: 'Excluir',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          danger: true,
                          onSelect: () => deleteTodo(td.id),
                        },
                      ],
                      td.text
                    )
                  }
                  className={`border-l-[3px] ${
                    td.checked ? 'border-l-transparent opacity-70' : prio.accentBorder
                  } transition-colors ${
                    isLinkedToPomo
                      ? 'bg-[var(--accent-primary)]/[0.08]'
                      : 'hover:bg-[var(--hover-tint)]'
                  }`}
                >
                  <div className="group flex items-center gap-2.5 px-3.5 py-3">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(td.id)}
                      title={isExpanded ? 'Recolher subtarefas' : 'Expandir subtarefas'}
                      aria-label={isExpanded ? 'Recolher subtarefas' : 'Expandir subtarefas'}
                      aria-expanded={isExpanded}
                      className={`w-6 h-6 inline-flex items-center justify-center rounded-md text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-[var(--hover-tint)] transition-colors shrink-0 cursor-pointer ${
                        subtasks.length > 0 || isExpanded
                          ? 'opacity-90'
                          : 'opacity-40 group-hover:opacity-90'
                      }`}
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={td.checked}
                      onClick={() => toggleTodo(td.id)}
                      aria-label={td.checked ? `Reabrir ${td.text}` : `Concluir ${td.text}`}
                      title={td.checked ? 'Reabrir' : 'Concluir'}
                      className={`w-5 h-5 rounded-md border-[1.5px] inline-flex items-center justify-center shrink-0 transition-all duration-150 active:scale-90 cursor-pointer ${
                        td.checked
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-xs'
                          : 'border-[var(--cg-ink-muted)]/50 bg-[var(--cg-surface-soft)] hover:border-[var(--accent-primary)]'
                      }`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 stroke-[2.5] transition-transform duration-150 ${
                          td.checked ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                        }`}
                      />
                    </button>

                    <div className="flex-1 min-w-0">
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onBlur={() => {
                            if (editingText.trim()) updateTodo(td.id, { text: editingText.trim() });
                            setEditingId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editingText.trim()) {
                                updateTodo(td.id, { text: editingText.trim() });
                              }
                              setEditingId(null);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          className="w-full px-2 py-0.5 text-sm rounded bg-[var(--cg-surface-soft)] border border-[var(--cg-accent)] text-[var(--cg-ink)] focus:outline-none"
                        />
                      ) : (
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            onDoubleClick={() => {
                              setEditingId(td.id);
                              setEditingText(td.text);
                            }}
                            className={`text-sm font-medium truncate ${
                              td.checked
                                ? 'line-through text-[var(--cg-ink-muted)]'
                                : 'text-[var(--cg-ink)]'
                            }`}
                          >
                            {td.text}
                          </div>

                          {subtasks.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleExpanded(td.id)}
                              title="Subtarefas concluídas"
                              className="shrink-0 inline-flex items-center gap-1.5 text-[10.5px] font-mono tabular-nums text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] cursor-pointer"
                            >
                              <span className="w-8 h-1.5 rounded-sm bg-white/10 overflow-hidden inline-block">
                                <span
                                  className="block h-full bg-emerald-400 transition-all"
                                  style={{
                                    width: `${Math.round((doneSubCount / subtasks.length) * 100)}%`,
                                  }}
                                />
                              </span>
                              <span>
                                {doneSubCount}/{subtasks.length}
                              </span>
                            </button>
                          )}

                          {(td.pomodoroSessions || 0) > 0 && (
                            <span
                              title={`${td.pomodoroSessions} sessões Pomodoro`}
                              className="shrink-0 inline-flex items-center gap-1 text-[10.5px] font-mono tabular-nums text-[#38BDF8]"
                            >
                              <Timer className="w-3 h-3" />
                              <span>{td.pomodoroSessions}×</span>
                            </span>
                          )}
                        </div>
                      )}

                      {(td.subject || td.dueDate || prof) && (
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--cg-ink-muted)] truncate">
                          {td.dueDate && (
                            <span
                              className={`font-mono tabular-nums ${
                                overdue
                                  ? 'text-rose-400 font-medium'
                                  : td.dueDate === todayIso
                                  ? 'text-[#38BDF8]'
                                  : ''
                              }`}
                            >
                              {td.dueDate === todayIso ? 'Hoje' : formatDateShortPt(td.dueDate)}
                            </span>
                          )}
                          {td.dueDate && td.subject && <span aria-hidden="true">·</span>}
                          {td.subject && <span>{td.subject}</span>}
                          {prof && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onOpenProfessor(prof.id)}
                                className="hover:text-[var(--cg-accent-text)] hover:underline underline-offset-2 cursor-pointer"
                              >
                                {prof.name}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!td.checked && (
                        <button
                          type="button"
                          onClick={() => focusOnTask(td.id)}
                          title={
                            isLinkedToPomo
                              ? 'Tarefa ativa no Pomodoro'
                              : 'Focar nesta tarefa no Pomodoro'
                          }
                          aria-label={`Focar ${td.text} no Pomodoro`}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            isLinkedToPomo
                              ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                              : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 text-[var(--cg-ink-muted)] hover:text-[var(--cg-accent-text)] hover:bg-white/[0.06]'
                          }`}
                        >
                          <Timer className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <span
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--cg-surface-soft)] text-[11px] font-medium text-[var(--cg-ink-muted)] tabular-nums"
                        aria-label={`Prioridade ${prio.label}`}
                      >
                        <span
                          className="w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: prio.color }}
                        />
                        <span>{prio.label}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => deleteTodo(td.id)}
                        title="Excluir"
                        aria-label={`Excluir ${td.text}`}
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-1.5 text-[var(--cg-ink-muted)] hover:text-rose-400 hover:bg-[var(--hover-tint)] rounded-lg transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pl-12 pr-4 pb-3.5 pt-0.5 space-y-1.5">
                      {subtasks.map((sub) => (
                        <div
                          key={sub.id}
                          className="group/sub flex items-center gap-2 py-1 px-2 rounded-lg hover:bg-[var(--hover-tint)]"
                        >
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={sub.done}
                            onClick={() => toggleSubtask(td.id, sub.id)}
                            aria-label={
                              sub.done
                                ? `Desmarcar subtarefa ${sub.text}`
                                : `Concluir subtarefa ${sub.text}`
                            }
                            className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer ${
                              sub.done
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-[var(--cg-ink-muted)]/50 bg-[var(--cg-surface-soft)] hover:border-[var(--accent-primary)]'
                            }`}
                          >
                            <Check
                              className={`w-2.5 h-2.5 stroke-[2.5] transition-transform duration-150 ${
                                sub.done ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                              }`}
                            />
                          </button>
                          <span
                            className={`text-xs flex-1 min-w-0 truncate ${
                              sub.done
                                ? 'line-through text-[var(--cg-ink-muted)]'
                                : 'text-[var(--cg-ink)]'
                            }`}
                          >
                            {sub.text}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeSubtask(td.id, sub.id)}
                            title="Remover subtarefa"
                            aria-label={`Remover subtarefa ${sub.text}`}
                            className="opacity-100 md:opacity-0 md:group-hover/sub:opacity-100 focus-visible:opacity-100 p-0.5 text-[var(--cg-ink-muted)] hover:text-rose-400 transition-opacity"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          addSubtask(td.id);
                        }}
                        className="flex items-center gap-1.5 pt-0.5"
                      >
                        <input
                          type="text"
                          value={subtaskDrafts[td.id] || ''}
                          onChange={(e) =>
                            setSubtaskDrafts((prev) => ({ ...prev, [td.id]: e.target.value }))
                          }
                          placeholder="Adicionar subtarefa..."
                          aria-label="Nova subtarefa"
                          className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)]/60 focus:outline-none focus:border-[var(--cg-accent)]"
                        />
                        <button
                          type="submit"
                          disabled={!(subtaskDrafts[td.id] || '').trim()}
                          title="Adicionar subtarefa"
                          aria-label="Adicionar subtarefa"
                          className="px-2 py-1 rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] disabled:opacity-40 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
