import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Hourglass,
  Plus,
} from 'lucide-react';
import {
  CALENDAR_CATEGORY_LABELS,
  type CalendarEvent,
  type CalendarSection,
  type CalendarTodo,
  type CalendarWorkspaceData,
  type TimetableWeekday,
} from '../../../../core/types/vault';
import {
  MONTH_NAMES_PT,
  WEEKDAY_FULL_PT,
  formatDateShortPt,
  getEffectiveEndDate,
  parseIsoDate,
  toIsoDate,
} from '../../../../shared/utils/calendarLogic';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { useCustomization } from '../../../../core/contexts/CustomizationProvider';
import { ModuleFormatConverterButton } from '../../../../shared/components/ModuleFormatConverter';

interface CalendarHomeViewProps {
  workspaceName: string;
  data: CalendarWorkspaceData;
  onUpdateData: (updater: (prev: CalendarWorkspaceData) => CalendarWorkspaceData) => void;
  onNavigate: (section: CalendarSection) => void;
}

const JS_DAY_TO_WEEKDAY: Record<number, TimetableWeekday | null> = {
  0: null,
  1: 'seg',
  2: 'ter',
  3: 'qua',
  4: 'qui',
  5: 'sex',
  6: null,
};

function diffIsoDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  return Math.round(
    (Date.UTC(b.year, b.monthIndex, b.day) - Date.UTC(a.year, a.monthIndex, a.day)) / 86400000
  );
}

function getCountdownMeta(daysLeft: number): {
  label: string;
  textClass: string;
  dotClass: string;
} {
  if (daysLeft <= 0) {
    return {
      label: 'Hoje',
      textClass: 'text-rose-400',
      dotClass: 'bg-rose-400',
    };
  }
  if (daysLeft === 1) {
    return {
      label: 'Amanhã',
      textClass: 'text-amber-300',
      dotClass: 'bg-amber-400',
    };
  }
  if (daysLeft <= 3) {
    return {
      label: `Em ${daysLeft} dias`,
      textClass: 'text-amber-200',
      dotClass: 'bg-amber-300',
    };
  }
  return {
    label: `Em ${daysLeft} dias`,
    textClass: 'text-[#7DD3FC]',
    dotClass: 'bg-[#38BDF8]',
  };
}

function isCountdownEvent(ev: CalendarEvent): boolean {
  return ev.category === 'prova' || ev.category === 'entrega';
}

export function CalendarHomeView({
  workspaceName,
  data,
  onUpdateData,
  onNavigate,
}: CalendarHomeViewProps) {
  const customization = useCustomization();
  const [quickTodo, setQuickTodo] = useState('');

  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const weekdayLabel = WEEKDAY_FULL_PT[now.getDay()];
  const monthLabel = MONTH_NAMES_PT[now.getMonth()];
  const todayWeekday = JS_DAY_TO_WEEKDAY[now.getDay()];

  const todayEvents = useMemo(() => {
    return data.events
      .filter((e) => {
        const end = e.endDate || e.date;
        return e.date <= todayIso && end >= todayIso;
      })
      .sort((a, b) => (a.startTime || '00:00').localeCompare(b.startTime || '00:00'));
  }, [data.events, todayIso]);

  const upcomingEvents = useMemo(() => {
    return data.events
      .filter((e) => e.date > todayIso)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''))
      .slice(0, 6);
  }, [data.events, todayIso]);

  const upcomingCountdowns = useMemo(() => {
    return data.events
      .filter((e) => isCountdownEvent(e) && getEffectiveEndDate(e) >= todayIso)
      .map((ev) => ({
        ev,
        daysLeft: Math.max(0, diffIsoDays(todayIso, ev.date)),
      }))
      .sort(
        (a, b) =>
          a.daysLeft - b.daysLeft ||
          a.ev.date.localeCompare(b.ev.date) ||
          (a.ev.startTime || '').localeCompare(b.ev.startTime || '')
      )
      .slice(0, 4);
  }, [data.events, todayIso]);

  const todayClasses = useMemo(() => {
    if (!todayWeekday) return [];
    const slotMap = new Map(data.timeSlots.map((s) => [s.id, s]));
    const profMap = new Map(data.professors.map((p) => [p.id, p]));
    return data.timetable
      .filter((entry) => entry.day === todayWeekday)
      .map((entry) => ({
        entry,
        slot: slotMap.get(entry.slotId),
        prof: entry.professorId ? profMap.get(entry.professorId) : undefined,
      }))
      .sort((a, b) => (a.slot?.start || '').localeCompare(b.slot?.start || ''));
  }, [data.professors, data.timeSlots, data.timetable, todayWeekday]);

  const pendingTodos = useMemo(() => {
    const prioRank = { alta: 0, media: 1, baixa: 2 };
    return data.todos
      .filter((t) => !t.checked)
      .sort((a, b) => {
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        return prioRank[a.priority] - prioRank[b.priority];
      });
  }, [data.todos]);

  const completedTodayCount = useMemo(
    () => data.todos.filter((t) => t.checked).length,
    [data.todos]
  );

  const toggleTodo = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      todos: prev.todos.map((t) => (t.id === id ? { ...t, checked: !t.checked } : t)),
    }));
  };

  const handleQuickAddTodo = (e: FormEvent) => {
    e.preventDefault();
    const text = quickTodo.trim();
    if (!text) return;
    const item: CalendarTodo = {
      id: generateId('todo'),
      text,
      checked: false,
      dueDate: todayIso,
      priority: 'media',
      createdAt: new Date().toISOString(),
    };
    onUpdateData((prev) => ({ ...prev, todos: [item, ...prev.todos] }));
    setQuickTodo('');
  };

  const totalTodos = data.todos.length;
  const todoPercent = totalTodos > 0 ? Math.round((completedTodayCount / totalTodos) * 100) : 0;
  const ringCircumference = 2 * Math.PI * 18;
  const ringDashOffset = ringCircumference * (1 - todoPercent / 100);

  const weekStrip = useMemo(() => {
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const labels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    return labels.map((lbl, idx) => {
      const d = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + idx);
      const iso = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
      const hasEv = data.events.some((ev) => ev.date <= iso && (ev.endDate || ev.date) >= iso);
      return { lbl, day: d.getDate(), iso, isToday: iso === todayIso, hasEv };
    });
  }, [data.events, todayIso]);

  return (
    <div className="h-full overflow-y-auto bg-transparent">
      <div className="max-w-5xl mx-auto px-6 py-8 md:px-10 md:py-10 space-y-9 odira-view-enter">
        {/* Serene Editorial Header */}
        <header className="odira-plain-header flex flex-wrap items-center justify-between gap-6 pb-6 border-b border-[var(--cg-border)]/70">
          <div className="flex items-center gap-5 min-w-0">
            <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden flex flex-col shrink-0">
              <div className="h-1.5 w-full bg-[#38BDF8]/80" />
              <div className="flex-1 flex flex-col items-center justify-center leading-none gap-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#7DD3FC]">
                  {monthLabel.slice(0, 3)}
                </span>
                <span className="font-editorial text-3xl sm:text-4xl font-bold text-[var(--cg-ink)] tabular-nums leading-none">
                  {now.getDate()}
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="text-xs text-[var(--cg-ink-muted)] font-mono">
                {workspaceName} · Pontual
              </div>
              <h1 className="font-editorial text-2xl sm:text-4xl font-bold text-[var(--cg-ink)] tracking-tight leading-tight text-balance">
                {weekdayLabel}, <span className="text-[#38BDF8]">{now.getDate()} de {monthLabel}</span>
              </h1>
              <p className="text-xs sm:text-sm text-[var(--cg-ink-muted)] tabular-nums">
                {todayEvents.length} {todayEvents.length === 1 ? 'compromisso hoje' : 'compromissos hoje'}
                <span aria-hidden="true"> · </span>
                {todayClasses.length} {todayClasses.length === 1 ? 'aula' : 'aulas'}
                <span aria-hidden="true"> · </span>
                {pendingTodos.length} {pendingTodos.length === 1 ? 'afazer aberto' : 'afazeres abertos'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0 flex-wrap">
            <ModuleFormatConverterButton
              domain="document"
              accentHex="#38BDF8"
              existingDocs={(data.studyDocs || []).slice(0, 25).map((d) => ({
                id: d.id,
                title: d.title,
                content: d.blocks.map((b) => b.content).filter(Boolean).join('\n\n'),
              }))}
            />
            <div className="flex items-center gap-3.5 shrink-0">
              <svg viewBox="0 0 44 44" className="w-12 h-12 -rotate-90 shrink-0" aria-hidden="true">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="var(--cg-border)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-[stroke-dashoffset] duration-300"
                />
              </svg>
              <div className="tabular-nums">
                <div className="text-base font-semibold text-[var(--cg-ink)] leading-tight">
                  {todoPercent}% concluído
                </div>
                <div className="text-xs text-[var(--cg-ink-muted)] mt-0.5">
                  {completedTodayCount} de {totalTodos} tarefas
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Quiet Portal Row — Compact 3-col shortcuts on mobile, rich single-elevation surfaces on sm+ */}
        {(() => {
          const portalCards = [
            {
              id: 'cal_agenda',
              label: 'Agenda',
              node: (
                <button
                  type="button"
                  onClick={() => onNavigate('cal_agenda')}
                  aria-label="Abrir Agenda"
                  className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#38BDF8]/45 p-3 sm:p-5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 sm:gap-4"
                >
                  <div className="hidden sm:grid grid-cols-7 gap-1 pt-0.5">
                    {weekStrip.map((d) => (
                      <div
                        key={d.iso}
                        className={`flex flex-col items-center py-1.5 rounded-lg text-[11px] font-mono tabular-nums transition-colors ${
                          d.isToday
                            ? 'bg-[#38BDF8]/18 text-[#7DD3FC] font-semibold'
                            : 'text-[var(--cg-ink-muted)]'
                        }`}
                      >
                        <span className="opacity-65 text-[9px]">{d.lbl}</span>
                        <span className="mt-0.5">{d.day}</span>
                        <span
                          className={`mt-1 w-1 h-1 rounded-full ${
                            d.hasEv ? 'bg-[#38BDF8]' : 'bg-transparent'
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="sm:pt-3 sm:border-t sm:border-[var(--cg-border)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 min-w-0">
                      <CalendarDays className="w-4 h-4 text-[#38BDF8] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#7DD3FC] transition-colors truncate">
                          Agenda
                        </div>
                        <div className="text-[10px] sm:text-xs text-[var(--cg-ink-muted)] tabular-nums truncate">
                          {data.events.length} eventos
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="hidden sm:block w-4 h-4 text-[var(--cg-ink-muted)] group-hover:text-[#38BDF8] shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ),
            },
            {
              id: 'cal_tarefas',
              label: 'Tarefas',
              node: (
                <button
                  type="button"
                  onClick={() => onNavigate('cal_tarefas')}
                  aria-label="Abrir Tarefas"
                  className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#38BDF8]/45 p-3 sm:p-5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 sm:gap-4"
                >
                  <div className="hidden sm:block py-2 space-y-2.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="text-[var(--cg-ink-muted)]">Ritmo de tarefas</span>
                      <span className="font-mono font-medium text-[#7DD3FC]">
                        {completedTodayCount}/{totalTodos}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--cg-border)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#38BDF8]/85 transition-all"
                        style={{ width: `${Math.max(todoPercent, totalTodos > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                  <div className="sm:pt-3 sm:border-t sm:border-[var(--cg-border)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 min-w-0">
                      <CheckSquare className="w-4 h-4 text-[#38BDF8] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#7DD3FC] transition-colors truncate">
                          Tarefas
                        </div>
                        <div className="text-[10px] sm:text-xs text-[var(--cg-ink-muted)] tabular-nums truncate">
                          {pendingTodos.length} pend.
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="hidden sm:block w-4 h-4 text-[var(--cg-ink-muted)] group-hover:text-[#38BDF8] shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ),
            },
            {
              id: 'cal_estudos',
              label: 'Estudos',
              node: (
                <button
                  type="button"
                  onClick={() => onNavigate('cal_estudos')}
                  aria-label="Abrir Estudos"
                  className="odira-surface-card group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#38BDF8]/45 p-3 sm:p-5 text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 sm:gap-4"
                >
                  <div className="hidden sm:grid py-1.5 grid-cols-3 divide-x divide-[var(--cg-border)]/60 text-center font-mono tabular-nums">
                    <div>
                      <div className="text-lg font-semibold text-[var(--cg-ink)]">{data.professors.length}</div>
                      <div className="text-[11px] text-[var(--cg-ink-muted)]">profs</div>
                    </div>
                    <div>
                      <div className="text-lg font-semibold text-[#38BDF8]">{data.studyDocs.length}</div>
                      <div className="text-[11px] text-[var(--cg-ink-muted)]">materiais</div>
                    </div>
                    <div>
                      <div className="text-lg font-semibold text-[var(--cg-ink)]">{data.timeSlots.length}</div>
                      <div className="text-[11px] text-[var(--cg-ink-muted)]">horários</div>
                    </div>
                  </div>
                  <div className="sm:pt-3 sm:border-t sm:border-[var(--cg-border)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 min-w-0">
                      <BookOpen className="w-4 h-4 text-[#38BDF8] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#7DD3FC] transition-colors truncate">
                          Estudos
                        </div>
                        <div className="text-[10px] sm:text-xs text-[var(--cg-ink-muted)] truncate">
                          {data.studyDocs.length} mat.
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="hidden sm:block w-4 h-4 text-[var(--cg-ink-muted)] group-hover:text-[#38BDF8] shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ),
            },
          ];
          const orderedPortals = customization
            ? customization.orderItems('pontual_home_cards', portalCards, (c) => c.id)
            : portalCards;
          return (
            <section className="grid grid-cols-3 gap-2 sm:gap-4">
              {orderedPortals.map((p) => (
                <div key={p.id} className="h-full">
                  {p.node}
                </div>
              ))}
            </section>
          );
        })()}

        {/* Contagem Regressiva — Calm Typographic Row */}
        {upcomingCountdowns.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--cg-ink-muted)]">
                <Hourglass className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Próximas provas &amp; entregas</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cal_agenda')}
                className="text-xs text-[#7DD3FC] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Ver na agenda
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {upcomingCountdowns.map(({ ev, daysLeft }) => {
                const meta = getCountdownMeta(daysLeft);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onNavigate('cal_agenda')}
                    className="odira-surface-card group rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#38BDF8]/45 px-4 py-3.5 text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-[var(--cg-ink-muted)] truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: ev.color || '#38BDF8' }}
                        />
                        {CALENDAR_CATEGORY_LABELS[ev.category]}
                      </span>
                      <span className={`font-mono font-medium tabular-nums inline-flex items-center gap-1.5 shrink-0 ${meta.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.label}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--cg-ink)] truncate group-hover:text-[#7DD3FC] transition-colors">
                        {ev.title}
                      </div>
                      <div className="mt-0.5 text-xs font-mono tabular-nums text-[var(--cg-ink-muted)] truncate">
                        {formatDateShortPt(ev.date)}
                        {ev.subject ? ` · ${ev.subject}` : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Balanced 2-Column Agenda & Afazeres */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Consolidated Calm Schedule */}
          <section className="lg:col-span-7 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] divide-y divide-[var(--cg-border)]/70 overflow-hidden">
            {/* Hoje */}
            <div>
              <div className="px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--cg-ink)]">
                  <CalendarDays className="w-4 h-4 text-[#38BDF8]" />
                  <span>Compromissos de hoje</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('cal_agenda')}
                  className="text-xs text-[var(--cg-ink-muted)] hover:text-[#7DD3FC] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Agenda</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {todayEvents.length === 0 ? (
                <div className="px-5 py-8 text-xs text-[var(--cg-ink-muted)] text-center">
                  Dia livre — nenhum compromisso marcado para hoje.
                </div>
              ) : (
                <div className="divide-y divide-[var(--cg-border)]/50 border-t border-[var(--cg-border)]/60">
                  {todayEvents.map((ev) => {
                    const showMeta = isCountdownEvent(ev);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onNavigate('cal_agenda')}
                        className="w-full px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: ev.color || '#38BDF8' }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-[var(--cg-ink)] truncate">
                            {ev.title}
                          </div>
                          {(ev.location || showMeta) && (
                            <div className="text-xs text-[var(--cg-ink-muted)] truncate mt-0.5">
                              {[showMeta ? `${CALENDAR_CATEGORY_LABELS[ev.category]} · Hoje` : null, ev.location]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </div>
                        <span className="font-mono text-xs tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                          {ev.allDay
                            ? 'Dia todo'
                            : ev.startTime
                              ? `${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ''}`
                              : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Aulas de hoje */}
            {todayClasses.length > 0 && (
              <div>
                <div className="px-5 py-3 flex items-center justify-between bg-[var(--cg-surface-soft)]/50">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--cg-ink-muted)]">
                    <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Aulas de hoje</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('cal_estudos')}
                    className="text-xs text-[var(--cg-ink-muted)] hover:text-[#7DD3FC] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Estudos</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="divide-y divide-[var(--cg-border)]/50 border-t border-[var(--cg-border)]/60">
                  {todayClasses.map(({ entry, slot, prof }) => (
                    <div key={entry.id} className="px-5 py-3 flex items-center gap-3">
                      <span className="font-mono text-xs tabular-nums text-[var(--cg-ink-muted)] w-24 shrink-0">
                        {slot ? `${slot.start}–${slot.end}` : '—'}
                      </span>
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: entry.color || '#38BDF8' }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-[var(--cg-ink)] truncate">{entry.subject}</div>
                        {(prof || entry.room) && (
                          <div className="text-xs text-[var(--cg-ink-muted)] truncate">
                            {[prof?.name, entry.room].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Próximos dias */}
            {upcomingEvents.length > 0 && (
              <div>
                <div className="px-5 py-3 bg-[var(--cg-surface-soft)]/50">
                  <span className="text-xs font-medium text-[var(--cg-ink-muted)]">
                    Próximos dias
                  </span>
                </div>
                <div className="divide-y divide-[var(--cg-border)]/50 border-t border-[var(--cg-border)]/60">
                  {upcomingEvents.map((ev) => {
                    const meta = isCountdownEvent(ev)
                      ? getCountdownMeta(Math.max(0, diffIsoDays(todayIso, ev.date)))
                      : null;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onNavigate('cal_agenda')}
                        className="w-full px-5 py-3 flex items-center gap-3 text-left hover:bg-[var(--cg-surface-soft)] transition-colors cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: ev.color || '#38BDF8' }}
                        />
                        <span className="text-sm text-[var(--cg-ink)] truncate flex-1">
                          {ev.title}
                        </span>
                        {meta && (
                          <span className={`text-xs font-mono tabular-nums shrink-0 ${meta.textClass}`}>
                            {meta.label}
                          </span>
                        )}
                        <span className="font-mono text-xs tabular-nums text-[var(--cg-ink-muted)] shrink-0">
                          {formatDateShortPt(ev.date)}
                          {!ev.allDay && ev.startTime ? ` · ${ev.startTime}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Right: Afazeres rápidos */}
          <section className="lg:col-span-5 rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--cg-border)]/70 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--cg-ink)]">
                <CheckSquare className="w-4 h-4 text-[#38BDF8]" />
                <span>Afazeres</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cal_tarefas')}
                className="text-xs text-[var(--cg-ink-muted)] hover:text-[#7DD3FC] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Ver todos</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <form
              onSubmit={handleQuickAddTodo}
              className="px-4 py-3 border-b border-[var(--cg-border)]/70 flex items-center gap-2 bg-[var(--cg-surface-soft)]/35"
            >
              <input
                type="text"
                value={quickTodo}
                onChange={(e) => setQuickTodo(e.target.value)}
                placeholder="Adicionar tarefa para hoje..."
                className="flex-1 bg-transparent text-xs text-[var(--cg-ink)] placeholder:text-[var(--cg-ink-muted)] focus:outline-none px-1"
              />
              <button
                type="submit"
                disabled={!quickTodo.trim()}
                aria-label="Adicionar tarefa"
                className="p-1.5 rounded-lg bg-[#38BDF8] text-zinc-950 disabled:opacity-35 hover:brightness-105 transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>

            {pendingTodos.length === 0 ? (
              <div className="px-5 py-9 text-xs text-[var(--cg-ink-muted)] text-center">
                Tudo em dia por aqui.
              </div>
            ) : (
              <div className="divide-y divide-[var(--cg-border)]/50">
                {pendingTodos.slice(0, 10).map((t) => {
                  const isOverdue = Boolean(t.dueDate && t.dueDate < todayIso);
                  return (
                    <div
                      key={t.id}
                      className="px-5 py-3 flex items-start gap-3 hover:bg-[var(--cg-surface-soft)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => toggleTodo(t.id)}
                        aria-label={`Concluir ${t.text}`}
                        className="mt-0.5 w-4 h-4 rounded border border-[var(--cg-border-strong)] hover:border-[#38BDF8] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        {t.checked && <Check className="w-3 h-3 text-[#38BDF8]" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-[var(--cg-ink)] leading-relaxed break-words">
                          {t.text}
                        </div>
                        {(t.dueDate || t.subject) && (
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                            {t.dueDate && (
                              <span className={isOverdue ? 'text-rose-400' : ''}>
                                {t.dueDate === todayIso ? 'Hoje' : formatDateShortPt(t.dueDate)}
                              </span>
                            )}
                            {t.dueDate && t.subject && <span aria-hidden="true">·</span>}
                            {t.subject && <span className="truncate">{t.subject}</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
