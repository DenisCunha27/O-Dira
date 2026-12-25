import { CollapsibleInspectorPanel } from '../../../../shared/ui';
import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  CalendarRange,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Copy,
  Hourglass,
  List,
  MapPin,
  PanelRight,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CALENDAR_CATEGORY_LABELS,
  type CalendarEvent,
  type CalendarEventCategory,
  type CalendarTodo,
  type CalendarWorkspaceData,
} from '../../../../core/types/vault';
import {
  CALENDAR_EVENT_COLORS,
  MONTH_NAMES_PT,
  MONTH_SHORT_PT,
  WEEKDAY_LETTERS_MON,
  WEEKDAY_LETTERS_SUN,
  WEEKDAY_SHORT_PT,
  computeMonthWeekSpans,
  formatDateHeaderPt,
  formatDateShortPt,
  getEffectiveEndDate,
  getEventsForDate,
  getMonthGrid,
  getWeekDays,
  jsDayToTimetableWeekday,
  parseIsoDate,
  shiftIsoDate,
  shiftMonth,
  shiftTimePreserveDuration,
  toIsoDate,
} from '../../../../shared/utils/calendarLogic';
import { generateId } from '../../../../shared/utils/vaultLogic';
import { useContextMenu } from '../../../../shared/ui/ContextMenu';

type ViewMode = 'mes' | 'semana' | 'lista';

const STICKER_PRESETS = ['', '★', '◆', '▲', '●', '✦', '⚑', '⚡', '✎', '◎'];

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 .. 23:00

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const n = parseInt(clean, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  return Math.round(
    (Date.UTC(b.year, b.monthIndex, b.day) - Date.UTC(a.year, a.monthIndex, a.day)) / 86400000
  );
}

function getCountdownBadge(ev: CalendarEvent, todayIso: string): {
  label: string;
  toneClass: string;
} | null {
  if (ev.category !== 'prova' && ev.category !== 'entrega') return null;
  if (getEffectiveEndDate(ev) < todayIso) return null;
  const daysLeft = Math.max(0, diffIsoDays(todayIso, ev.date));
  if (daysLeft === 0) {
    return {
      label: 'Hoje!',
      toneClass: 'bg-rose-500/18 text-rose-300 border-rose-400/35',
    };
  }
  if (daysLeft === 1) {
    return {
      label: 'Amanhã',
      toneClass: 'bg-amber-500/18 text-amber-300 border-amber-400/35',
    };
  }
  if (daysLeft <= 3) {
    return {
      label: `Faltam ${daysLeft} dias`,
      toneClass: 'bg-amber-500/12 text-amber-200 border-amber-400/25',
    };
  }
  return {
    label: `Faltam ${daysLeft} dias`,
    toneClass: 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] border-[var(--cg-accent)]/25',
  };
}

interface SamsungCalendarViewProps {
  data: CalendarWorkspaceData;
  onUpdateData: (updater: (prev: CalendarWorkspaceData) => CalendarWorkspaceData) => void;
  onOpenTimetable: () => void;
  onOpenProfessor: (profId: string) => void;
  externalCreateTrigger?: number;
}

export function SamsungCalendarView({
  data,
  onUpdateData,
  onOpenTimetable,
  onOpenProfessor,
  externalCreateTrigger,
}: SamsungCalendarViewProps) {
  const { openMenu } = useContextMenu();
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const todayDayNum = now.getDate();

  const [viewMode, setViewMode] = useState<ViewMode>('mes');
  const [cursorYear, setCursorYear] = useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(now.getMonth());
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(now.getFullYear());
  const [sheetOpen, setSheetOpen] = useState(true);
  const [showTasksOnGrid, setShowTasksOnGrid] = useState(true);
  const [showClassesOnSheet, setShowClassesOnSheet] = useState(true);
  const [draggingEventId, setDraggingEventId] = useState<string | null>(null);
  const [dropTargetIso, setDropTargetIso] = useState<string | null>(null);

  // Instant inline quick-add in day sheet
  const [quickTitle, setQuickTitle] = useState('');
  const [quickColor, setQuickColor] = useState(CALENDAR_EVENT_COLORS[0].hex);

  // Full event modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fTitle, setFTitle] = useState('');
  const [fDate, setFDate] = useState(todayIso);
  const [fEndDate, setFEndDate] = useState('');
  const [fAllDay, setFAllDay] = useState(true);
  const [fStartTime, setFStartTime] = useState('09:00');
  const [fEndTime, setFEndTime] = useState('10:00');
  const [fColor, setFColor] = useState(CALENDAR_EVENT_COLORS[0].hex);
  const [fCategory, setFCategory] = useState<CalendarEventCategory>('evento');
  const [fLocation, setFLocation] = useState('');
  const [fSubject, setFSubject] = useState('');
  const [fProfId, setFProfId] = useState('');
  const [fSticker, setFSticker] = useState('');
  const [fNotes, setFNotes] = useState('');
  const [fError, setFError] = useState('');

  // Track external "+" header trigger
  const [lastTrigger, setLastTrigger] = useState(externalCreateTrigger || 0);
  if (externalCreateTrigger && externalCreateTrigger !== lastTrigger) {
    setLastTrigger(externalCreateTrigger);
    setEditingId(null);
    setFTitle('');
    setFDate(selectedIso);
    setFEndDate('');
    setFAllDay(true);
    setFStartTime('09:00');
    setFEndTime('10:00');
    setFColor(CALENDAR_EVENT_COLORS[0].hex);
    setFCategory('evento');
    setFLocation('');
    setFSubject('');
    setFProfId('');
    setFSticker('');
    setFNotes('');
    setFError('');
    setModalOpen(true);
  }

  const profMap = useMemo(
    () => new Map(data.professors.map((p) => [p.id, p])),
    [data.professors]
  );

  const slotMap = useMemo(
    () => new Map(data.timeSlots.map((s) => [s.id, s])),
    [data.timeSlots]
  );

  const monthCells = useMemo(
    () => getMonthGrid(cursorYear, cursorMonth, data.firstDayOfWeek, todayIso),
    [cursorYear, cursorMonth, data.firstDayOfWeek, todayIso]
  );

  const weekRows = useMemo(() => {
    const rows = [];
    for (let i = 0; i < monthCells.length; i += 7) {
      rows.push(monthCells.slice(i, i + 7));
    }
    return rows;
  }, [monthCells]);

  const activeWeekDays = useMemo(
    () => getWeekDays(selectedIso, data.firstDayOfWeek, todayIso),
    [selectedIso, data.firstDayOfWeek, todayIso]
  );

  const weekdayLetters =
    data.firstDayOfWeek === 1 ? WEEKDAY_LETTERS_MON : WEEKDAY_LETTERS_SUN;

  const selectedDayEvents = useMemo(
    () => getEventsForDate(data.events, selectedIso),
    [data.events, selectedIso]
  );

  const selectedDayTodos = useMemo(
    () => data.todos.filter((t) => t.dueDate === selectedIso),
    [data.todos, selectedIso]
  );

  const selectedDayClasses = useMemo(() => {
    const { weekday } = parseIsoDate(selectedIso);
    const wd = jsDayToTimetableWeekday(weekday);
    if (!wd) return [];
    const slotOrder = new Map(data.timeSlots.map((s, i) => [s.id, i]));
    return data.timetable
      .filter((e) => e.day === wd && slotMap.has(e.slotId))
      .sort((a, b) => (slotOrder.get(a.slotId) ?? 99) - (slotOrder.get(b.slotId) ?? 99));
  }, [selectedIso, data.timetable, data.timeSlots, slotMap]);

  const todosByDate = useMemo(() => {
    const m = new Map<string, CalendarTodo[]>();
    if (!showTasksOnGrid) return m;
    for (const t of data.todos) {
      if (!t.dueDate || t.showOnCalendar === false) continue;
      const arr = m.get(t.dueDate) || [];
      arr.push(t);
      m.set(t.dueDate, arr);
    }
    return m;
  }, [data.todos, showTasksOnGrid]);

  const openNewEventModal = (dateIso = selectedIso, startTime?: string) => {
    setEditingId(null);
    setFTitle('');
    setFDate(dateIso);
    setFEndDate('');
    setFAllDay(!startTime);
    setFStartTime(startTime || '09:00');
    setFEndTime(startTime ? `${String(Math.min(23, Number(startTime.slice(0, 2)) + 1)).padStart(2, '0')}:00` : '10:00');
    setFColor(CALENDAR_EVENT_COLORS[0].hex);
    setFCategory('evento');
    setFLocation('');
    setFSubject('');
    setFProfId('');
    setFSticker('');
    setFNotes('');
    setFError('');
    setModalOpen(true);
  };

  const openEditEventModal = (ev: CalendarEvent) => {
    setEditingId(ev.id);
    setFTitle(ev.title);
    setFDate(ev.date);
    setFEndDate(ev.endDate && ev.endDate > ev.date ? ev.endDate : '');
    setFAllDay(ev.allDay);
    setFStartTime(ev.startTime || '09:00');
    setFEndTime(ev.endTime || '10:00');
    setFColor(ev.color || CALENDAR_EVENT_COLORS[0].hex);
    setFCategory(ev.category || 'evento');
    setFLocation(ev.location || '');
    setFSubject(ev.subject || '');
    setFProfId(ev.professorId || '');
    setFSticker(ev.sticker || '');
    setFNotes(ev.notes || '');
    setFError('');
    setModalOpen(true);
  };

  const handleSaveEvent = (e: FormEvent) => {
    e.preventDefault();
    if (!fTitle.trim()) {
      setFError('Informe um título.');
      return;
    }
    const nowIso = new Date().toISOString();
    const existing = editingId ? data.events.find((x) => x.id === editingId) : undefined;
    const cleanEnd = fEndDate && fEndDate >= fDate ? fEndDate : undefined;
    const payload: CalendarEvent = {
      id: editingId || generateId('cev'),
      title: fTitle.trim(),
      date: fDate,
      endDate: cleanEnd,
      allDay: fAllDay,
      startTime: fAllDay ? undefined : fStartTime,
      endTime: fAllDay ? undefined : fEndTime,
      color: fColor,
      category: fCategory,
      location: fLocation.trim() || undefined,
      subject: fSubject.trim() || undefined,
      professorId: fProfId || undefined,
      sticker: fSticker || undefined,
      notes: fNotes.trim() || undefined,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({
      ...prev,
      events: editingId
        ? prev.events.map((x) => (x.id === editingId ? payload : x))
        : [...prev.events, payload],
    }));
    setSelectedIso(payload.date);
    const parsed = parseIsoDate(payload.date);
    setCursorYear(parsed.year);
    setCursorMonth(parsed.monthIndex);
    setModalOpen(false);
  };

  const deleteEvent = (id: string) => {
    onUpdateData((prev) => ({
      ...prev,
      events: prev.events.filter((x) => x.id !== id),
    }));
  };

  const duplicateEvent = (ev: CalendarEvent, deltaDays = 0) => {
    const nextDate = deltaDays ? shiftIsoDate(ev.date, deltaDays) : ev.date;
    const spanDays =
      ev.endDate && ev.endDate > ev.date
        ? Math.round(
            (new Date(ev.endDate).getTime() - new Date(ev.date).getTime()) / 86400000
          )
        : 0;
    const nowIso = new Date().toISOString();
    const copy: CalendarEvent = {
      ...ev,
      id: generateId('cev'),
      date: nextDate,
      endDate: spanDays > 0 ? shiftIsoDate(nextDate, spanDays) : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({ ...prev, events: [...prev.events, copy] }));
  };

  const addQuickEvent = (e: FormEvent) => {
    e.preventDefault();
    const clean = quickTitle.trim();
    if (!clean) return;
    const nowIso = new Date().toISOString();
    const ev: CalendarEvent = {
      id: generateId('cev'),
      title: clean,
      date: selectedIso,
      allDay: true,
      color: quickColor,
      category: 'evento',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({ ...prev, events: [...prev.events, ev] }));
    setQuickTitle('');
  };

  const addQuickTodoOnDate = (dateIso: string) => {
    const nowIso = new Date().toISOString();
    const todo: CalendarTodo = {
      id: generateId('ctd'),
      text: 'Nova tarefa',
      checked: false,
      dueDate: dateIso,
      priority: 'media',
      showOnCalendar: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({ ...prev, todos: [todo, ...prev.todos] }));
    setSelectedIso(dateIso);
    setSheetOpen(true);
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

  const goToday = () => {
    const p = parseIsoDate(todayIso);
    setCursorYear(p.year);
    setCursorMonth(p.monthIndex);
    setSelectedIso(todayIso);
  };

  const stepNav = (delta: number) => {
    if (viewMode === 'semana') {
      const next = shiftIsoDate(selectedIso, delta * 7);
      setSelectedIso(next);
      const p = parseIsoDate(next);
      setCursorYear(p.year);
      setCursorMonth(p.monthIndex);
    } else if (viewMode === 'lista') {
      const next = shiftIsoDate(selectedIso, delta);
      setSelectedIso(next);
      const p = parseIsoDate(next);
      setCursorYear(p.year);
      setCursorMonth(p.monthIndex);
    } else {
      const shifted = shiftMonth(cursorYear, cursorMonth, delta);
      setCursorYear(shifted.year);
      setCursorMonth(shifted.monthIndex);
    }
  };

  const jumpToEvent = (ev: CalendarEvent) => {
    const p = parseIsoDate(ev.date);
    setCursorYear(p.year);
    setCursorMonth(p.monthIndex);
    setSelectedIso(ev.date);
    setSheetOpen(true);
  };

  const moveEventToDate = (eventId: string, targetIso: string, nextStartTime?: string) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      events: prev.events.map((ev) => {
        if (ev.id !== eventId) return ev;
        const spanDays =
          ev.endDate && ev.endDate > ev.date
            ? Math.round(
                (new Date(ev.endDate).getTime() - new Date(ev.date).getTime()) / 86400000
              )
            : 0;
        const shiftedTimes = nextStartTime
          ? shiftTimePreserveDuration(ev.startTime, ev.endTime, nextStartTime)
          : null;
        return {
          ...ev,
          date: targetIso,
          endDate: spanDays > 0 ? shiftIsoDate(targetIso, spanDays) : undefined,
          ...(shiftedTimes
            ? {
                allDay: false,
                startTime: shiftedTimes.startTime,
                endTime: shiftedTimes.endTime,
              }
            : {}),
          updatedAt: nowIso,
        };
      }),
    }));
    setSelectedIso(targetIso);
  };

  const postponeEventToTomorrow = (ev: CalendarEvent) => {
    const baseIso = ev.date < todayIso ? todayIso : ev.date;
    const tomorrowIso = shiftIsoDate(baseIso, 1);
    moveEventToDate(ev.id, tomorrowIso);
  };

  const openEventContextMenu = (e: React.MouseEvent, ev: CalendarEvent) => {
    e.stopPropagation();
    openMenu(
      e,
      [
        {
          id: 'ev_edit',
          label: 'Editar',
          onSelect: () => openEditEventModal(ev),
        },
        {
          id: 'ev_dup',
          label: 'Duplicar Evento',
          icon: <Copy className="w-3.5 h-3.5" />,
          onSelect: () => duplicateEvent(ev, 0),
        },
        {
          id: 'ev_postpone',
          label: 'Adiar para Amanhã',
          icon: <CalendarRange className="w-3.5 h-3.5" />,
          onSelect: () => postponeEventToTomorrow(ev),
        },
        {
          id: 'ev_next_week',
          label: 'Duplicar p/ próxima semana',
          icon: <CalendarDays className="w-3.5 h-3.5" />,
          onSelect: () => duplicateEvent(ev, 7),
        },
        { type: 'divider', id: 'ev_d1' },
        {
          id: 'ev_del',
          label: 'Excluir',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          onSelect: () => deleteEvent(ev.id),
        },
      ],
      ev.title
    );
  };

  const openDayContextMenu = (e: React.MouseEvent, iso: string) => {
    openMenu(
      e,
      [
        {
          id: 'day_new_ev',
          label: 'Novo evento',
          icon: <Plus className="w-3.5 h-3.5" />,
          onSelect: () => {
            setSelectedIso(iso);
            openNewEventModal(iso);
          },
        },
        {
          id: 'day_new_td',
          label: 'Nova tarefa neste dia',
          icon: <CheckSquare className="w-3.5 h-3.5" />,
          onSelect: () => addQuickTodoOnDate(iso),
        },
        { type: 'divider', id: 'day_d1' },
        {
          id: 'day_tt',
          label: 'Abrir horários',
          icon: <Clock className="w-3.5 h-3.5" />,
          onSelect: onOpenTimetable,
        },
      ],
      formatDateHeaderPt(iso)
    );
  };

  // Grouped agenda entries for Lista view (current month)
  const monthAgendaGroups = useMemo(() => {
    const prefix = `${cursorYear}-${String(cursorMonth + 1).padStart(2, '0')}`;
    const map = new Map<string, { events: CalendarEvent[]; todos: CalendarTodo[] }>();
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${prefix}-${String(d).padStart(2, '0')}`;
      const evs = getEventsForDate(data.events, iso);
      const tds = showTasksOnGrid
        ? data.todos.filter((t) => t.dueDate === iso && t.showOnCalendar !== false)
        : [];
      if (evs.length > 0 || tds.length > 0) {
        map.set(iso, { events: evs, todos: tds });
      }
    }
    return Array.from(map.entries());
  }, [cursorYear, cursorMonth, data.events, data.todos, showTasksOnGrid]);

  const upcomingCountdowns = useMemo(() => {
    return data.events
      .filter((ev) => (ev.category === 'prova' || ev.category === 'entrega') && getEffectiveEndDate(ev) >= todayIso)
      .map((ev) => ({
        ev,
        daysLeft: Math.max(0, diffIsoDays(todayIso, ev.date)),
        badge: getCountdownBadge(ev, todayIso),
      }))
      .sort(
        (a, b) =>
          a.daysLeft - b.daysLeft ||
          a.ev.date.localeCompare(b.ev.date) ||
          (a.ev.startTime || '').localeCompare(b.ev.startTime || '')
      )
      .slice(0, 5);
  }, [data.events, todayIso]);

  const weekBannerSpans = useMemo(() => {
    const allDayOrMulti = data.events.filter(
      (ev) => ev.allDay || getEffectiveEndDate(ev) > ev.date
    );
    return computeMonthWeekSpans(activeWeekDays, allDayOrMulti);
  }, [activeWeekDays, data.events]);

  const weekBannerLaneCount = useMemo(
    () => weekBannerSpans.reduce((max, s) => Math.max(max, s.lane + 1), 0),
    [weekBannerSpans]
  );

  const maxVisibleLanes = weekRows.length >= 6 ? 3 : 4;

  return (
    <div className="h-full flex flex-col bg-transparent overflow-hidden select-none">
      {/* Samsung One UI-inspired top bar */}
      <div className="shrink-0 h-11 sm:h-12 px-3 sm:px-4 flex items-center justify-between gap-3 border-b border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setPickerYear(cursorYear);
              setMonthPickerOpen((v) => !v);
            }}
            title="Escolher mês e ano"
            aria-label="Escolher mês e ano"
            className="flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-xl hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0"
          >
            <span className="font-editorial text-lg sm:text-2xl font-semibold tracking-tight text-[var(--cg-ink)]">
              {MONTH_NAMES_PT[cursorMonth]}
            </span>
            <span className="text-base sm:text-xl font-normal text-[var(--cg-ink-muted)] tabular-nums">
              {cursorYear}
            </span>
            <ChevronDown className="w-4 h-4 text-[var(--cg-ink-muted)] shrink-0" />
          </button>

          {monthPickerOpen && (
            <div className="absolute left-0 top-full mt-1.5 z-40 w-64 p-3 rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] shadow-2xl">
              <div className="flex items-center justify-between mb-2.5 px-1">
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y - 1)}
                  title="Ano anterior"
                  aria-label="Ano anterior"
                  className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-semibold tabular-nums text-[var(--cg-ink)]">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y + 1)}
                  title="Próximo ano"
                  aria-label="Próximo ano"
                  className="p-1 rounded-lg text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {MONTH_SHORT_PT.map((mLabel, idx) => {
                  const active = idx === cursorMonth && pickerYear === cursorYear;
                  return (
                    <button
                      key={mLabel}
                      type="button"
                      onClick={() => {
                        setCursorYear(pickerYear);
                        setCursorMonth(idx);
                        setMonthPickerOpen(false);
                      }}
                      className={`py-1.5 text-xs font-medium rounded-lg capitalize transition-colors ${
                        active
                          ? 'bg-[var(--cg-accent)] text-white'
                          : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06]'
                      }`}
                    >
                      {mLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-0.5 ml-1">
            <button
              type="button"
              onClick={() => stepNav(-1)}
              title={
                viewMode === 'semana'
                  ? 'Semana anterior'
                  : viewMode === 'lista'
                  ? 'Dia anterior'
                  : 'Mês anterior'
              }
              aria-label={
                viewMode === 'semana'
                  ? 'Semana anterior'
                  : viewMode === 'lista'
                  ? 'Dia anterior'
                  : 'Mês anterior'
              }
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepNav(1)}
              title={
                viewMode === 'semana'
                  ? 'Próxima semana'
                  : viewMode === 'lista'
                  ? 'Próximo dia'
                  : 'Próximo mês'
              }
              aria-label={
                viewMode === 'semana'
                  ? 'Próxima semana'
                  : viewMode === 'lista'
                  ? 'Próximo dia'
                  : 'Próximo mês'
              }
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.06] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Iconic Samsung-style Today badge icon displaying today's day number */}
          <button
            type="button"
            onClick={goToday}
            title={`Ir para hoje (${formatDateShortPt(todayIso)})`}
            aria-label="Ir para hoje"
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[var(--cg-accent)] transition-colors"
          >
            <span className="w-5 h-5 rounded-[5px] border border-current text-[10px] font-bold tabular-nums leading-none flex flex-col items-center justify-center text-[var(--cg-ink)]">
              <span className="w-full h-[3px] bg-[var(--cg-accent)] rounded-t-[3px] -mt-[1px] mb-[1px]" />
              {todayDayNum}
            </span>
          </button>

          {/* Smooth View Switcher: Mensal · Semanal · Agenda Diária */}
          <div
            role="tablist"
            aria-label="Modo de visualização do calendário"
            className="flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--cg-surface)] border border-[var(--cg-border)]"
          >
            {(
              [
                { id: 'mes', label: 'Mensal', icon: CalendarDays },
                { id: 'semana', label: 'Semanal', icon: Columns3 },
                { id: 'lista', label: 'Agenda Diária', icon: List },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(id)}
                  title={label}
                  className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-lg text-[11px] font-medium transition-all duration-200 ${
                    active
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] shadow-xs'
                      : 'text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowTasksOnGrid((v) => !v)}
            title={showTasksOnGrid ? 'Ocultar afazeres na grade' : 'Mostrar afazeres na grade'}
            aria-label="Alternar afazeres na grade"
            aria-pressed={showTasksOnGrid}
            className={`w-8 h-8 inline-flex items-center justify-center rounded-xl border transition-colors ${
              showTasksOnGrid
                ? 'border-[var(--cg-accent)]/40 bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateData((prev) => ({
                ...prev,
                firstDayOfWeek: prev.firstDayOfWeek === 0 ? 1 : 0,
              }))
            }
            title={
              data.firstDayOfWeek === 0
                ? 'Semana começa no Domingo (clique p/ Segunda)'
                : 'Semana começa na Segunda (clique p/ Domingo)'
            }
            aria-label="Alternar primeiro dia da semana"
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[11px] font-mono text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] transition-colors"
          >
            {data.firstDayOfWeek === 0 ? 'D' : 'S'}
          </button>

          <button
            type="button"
            onClick={() => setSheetOpen((v) => !v)}
            title={sheetOpen ? 'Ocultar painel do dia' : 'Mostrar painel do dia'}
            aria-label="Alternar painel do dia"
            aria-pressed={sheetOpen}
            className={`w-8 h-8 inline-flex items-center justify-center rounded-xl border transition-colors ${
              sheetOpen
                ? 'border-[var(--cg-border)] bg-[var(--cg-surface-soft)] text-[var(--cg-ink)]'
                : 'border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => openNewEventModal(selectedIso)}
            title="Novo evento"
            aria-label="Novo evento"
            className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Subtle Contador Regressivo ribbon for upcoming Prova & Entrega */}
      {upcomingCountdowns.length > 0 && (
        <div className="shrink-0 px-5 py-2 border-b border-[var(--cg-border)] bg-[var(--cg-surface)]/70 flex items-center gap-2 overflow-x-auto">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--cg-ink-muted)] shrink-0">
            <Hourglass className="w-3.5 h-3.5 text-[var(--cg-accent-text)]" />
            <span>Próximos prazos</span>
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            {upcomingCountdowns.map(({ ev, badge }) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => jumpToEvent(ev)}
                title={`${CALENDAR_CATEGORY_LABELS[ev.category]} · ${ev.title} (${formatDateShortPt(ev.date)})`}
                className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] hover:border-[var(--cg-accent)]/50 transition-colors shrink-0 max-w-[240px]"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: ev.color || '#EF4444' }}
                />
                <span className="text-[11px] font-medium text-[var(--cg-ink)] truncate">
                  {ev.title}
                </span>
                {badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-semibold tabular-nums border shrink-0 ${badge.toneClass}`}
                  >
                    {badge.label}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Split: Calendar Surface + Samsung Day Sheet */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left/Main Calendar Surface */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden p-3 sm:p-4">
          {viewMode === 'mes' && (
            <div className="odira-surface-card flex-1 min-h-0 flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
              {/* Weekday Letter Strip — Samsung One UI colored Sun/Sat */}
              <div className="grid grid-cols-7 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {weekdayLetters.map((letter, idx) => {
                  const jsDay = (data.firstDayOfWeek + idx) % 7;
                  const tone =
                    jsDay === 0
                      ? 'text-rose-500 dark:text-[#F87171]'
                      : jsDay === 6
                      ? 'text-blue-500 dark:text-[#60A5FA]'
                      : 'text-[var(--cg-ink-muted)]';
                  return (
                    <div
                      key={`${letter}_${idx}`}
                      className={`py-2 text-center text-[11px] font-semibold tracking-wider ${tone}`}
                    >
                      {letter}
                    </div>
                  );
                })}
              </div>

              {/* Week Rows with true multi-day horizontal spanning bars */}
              <div className="flex-1 min-h-0 flex flex-col divide-y divide-[var(--border-subtle)]">
                {weekRows.map((week, rowIdx) => {
                  const spans = computeMonthWeekSpans(week, data.events);
                  const visibleSpans = spans.filter((s) => s.lane < maxVisibleLanes);
                  const overflowCountByCol = new Array(7).fill(0);
                  for (const s of spans) {
                    if (s.lane >= maxVisibleLanes) {
                      for (let c = s.startCol; c < s.startCol + s.span; c++) {
                        overflowCountByCol[c]++;
                      }
                    }
                  }

                  return (
                    <div key={rowIdx} className="flex-1 min-h-0 relative flex flex-col">
                      {/* Clickable Day Background Cells */}
                      <div className="absolute inset-0 grid grid-cols-7 divide-x divide-[var(--border-subtle)]/50">
                        {week.map((cell) => {
                          const isSelected = cell.iso === selectedIso;
                          const isWeekend = cell.weekday === 0 || cell.weekday === 6;
                          return (
                            <button
                              key={cell.iso}
                              type="button"
                              onClick={() => {
                                setSelectedIso(cell.iso);
                                if (!cell.inCurrentMonth) {
                                  setCursorYear(cell.year);
                                  setCursorMonth(cell.monthIndex);
                                }
                              }}
                              onDoubleClick={() => {
                                setSelectedIso(cell.iso);
                                openNewEventModal(cell.iso);
                              }}
                              onContextMenu={(e) => openDayContextMenu(e, cell.iso)}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dropTargetIso !== cell.iso) setDropTargetIso(cell.iso);
                              }}
                              onDragLeave={() => {
                                if (dropTargetIso === cell.iso) setDropTargetIso(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const evId =
                                  e.dataTransfer.getData('text/plain') || draggingEventId;
                                setDropTargetIso(null);
                                setDraggingEventId(null);
                                if (evId) moveEventToDate(evId, cell.iso);
                              }}
                              aria-label={formatDateHeaderPt(cell.iso)}
                              className={`h-full w-full text-left transition-colors relative focus-visible:outline-none ${
                                dropTargetIso === cell.iso
                                  ? 'bg-[var(--accent-primary)]/20 ring-2 ring-inset ring-[var(--accent-primary)] rounded-lg'
                                  : isSelected
                                  ? 'bg-[var(--accent-primary)]/[0.10] ring-1 ring-inset ring-[var(--accent-primary)]/65 rounded-lg'
                                  : isWeekend
                                  ? 'bg-[var(--cg-ink)]/[0.018] hover:bg-[var(--hover-tint)]'
                                  : 'hover:bg-[var(--hover-tint)]'
                              }`}
                            />
                          );
                        })}
                      </div>

                      {/* Day Numbers Header Row */}
                      <div className="relative z-10 grid grid-cols-7 pointer-events-none pt-1.5 pb-1">
                        {week.map((cell) => {
                          const isSun = cell.weekday === 0;
                          const isSat = cell.weekday === 6;
                          const dayTodos = todosByDate.get(cell.iso) || [];
                          const openTodoCount = dayTodos.filter((t) => !t.checked).length;

                          return (
                            <div
                              key={cell.iso}
                              className="flex items-center justify-center relative px-1"
                            >
                              <span
                                className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs tabular-nums transition-colors ${
                                  cell.isToday
                                    ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] font-bold ring-2 ring-[var(--accent-primary)]/30 shadow-xs'
                                    : !cell.inCurrentMonth
                                    ? 'text-[var(--cg-ink-muted)]/40'
                                    : isSun
                                    ? 'text-rose-500 dark:text-[#F87171] font-semibold'
                                    : isSat
                                    ? 'text-blue-500 dark:text-[#93C5FD] font-semibold'
                                    : 'text-[var(--cg-ink)] font-medium'
                                }`}
                              >
                                {cell.day}
                              </span>
                              {openTodoCount > 0 && (
                                <span
                                  className="absolute right-2 top-1 text-[9px] font-mono tabular-nums text-[var(--cg-ink-muted)]"
                                  aria-hidden="true"
                                >
                                  ✓{openTodoCount}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Multi-day & Single-day Samsung-style Rounded Event Bars */}
                      <div className="relative z-10 flex-1 min-h-0 px-0 space-y-[3px] pointer-events-none overflow-hidden">
                        {Array.from({ length: maxVisibleLanes }, (_, laneIdx) => {
                          const laneSpans = visibleSpans.filter((s) => s.lane === laneIdx);
                          if (laneSpans.length === 0) return null;
                          return (
                            <div
                              key={laneIdx}
                              className="grid grid-cols-7 gap-x-0 h-[19px] items-center"
                            >
                              {laneSpans.map((seg) => {
                                const ev = seg.event;
                                const isMulti = getEffectiveEndDate(ev) > ev.date || ev.allDay;
                                const radiusClass =
                                  seg.continuesLeft && seg.continuesRight
                                    ? 'rounded-none'
                                    : seg.continuesLeft
                                    ? 'rounded-r-[5px] rounded-l-none'
                                    : seg.continuesRight
                                    ? 'rounded-l-[5px] rounded-r-none'
                                    : 'rounded-[5px]';
                                const marginClass = `${seg.continuesLeft ? 'ml-0' : 'ml-[3px]'} ${
                                  seg.continuesRight ? 'mr-0' : 'mr-[3px]'
                                }`;
                                return (
                                  <button
                                    key={`${ev.id}_${seg.startCol}`}
                                    type="button"
                                    draggable
                                    onDragStart={(e) => {
                                      e.stopPropagation();
                                      e.dataTransfer.setData('text/plain', ev.id);
                                      e.dataTransfer.effectAllowed = 'move';
                                      setDraggingEventId(ev.id);
                                    }}
                                    onDragEnd={() => {
                                      setDraggingEventId(null);
                                      setDropTargetIso(null);
                                    }}
                                    style={{
                                      gridRow: 1,
                                      gridColumn: `${seg.startCol + 1} / span ${seg.span}`,
                                      backgroundColor: isMulti
                                        ? hexAlpha(ev.color, 0.24)
                                        : hexAlpha(ev.color, 0.16),
                                      borderColor: hexAlpha(ev.color, 0.35),
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedIso(week[seg.startCol].iso);
                                      openEditEventModal(ev);
                                    }}
                                    onContextMenu={(e) => openEventContextMenu(e, ev)}
                                    title={`${ev.title}${ev.startTime ? ` · ${ev.startTime}` : ''} (arraste para mover de dia)`}
                                    className={`pointer-events-auto h-[18px] px-1.5 flex items-center gap-1 text-[10.5px] font-medium text-[var(--cg-ink)] border leading-none truncate text-left hover:brightness-110 transition-all cursor-grab active:cursor-grabbing ${
                                      draggingEventId === ev.id ? 'opacity-50' : ''
                                    } ${radiusClass} ${marginClass}`}
                                  >
                                    {!seg.continuesLeft && (
                                      <span
                                        className="w-[3px] h-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: ev.color }}
                                        aria-hidden="true"
                                      />
                                    )}
                                    {ev.sticker && !seg.continuesLeft && (
                                      <span className="shrink-0 text-[10px] opacity-90">
                                        {ev.sticker}
                                      </span>
                                    )}
                                    <span className="truncate">{ev.title}</span>
                                    {!ev.allDay && ev.startTime && seg.span === 1 && (
                                      <span className="ml-auto text-[9.5px] font-mono tabular-nums opacity-65 shrink-0 hidden xl:inline">
                                        {ev.startTime}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}

                        {/* Subtle due-task micro-lines & +N overflow */}
                        <div className="grid grid-cols-7">
                          {week.map((cell, cIdx) => {
                            const extra = overflowCountByCol[cIdx];
                            const colTodos = todosByDate.get(cell.iso) || [];
                            const showTodoLine = extra === 0 && colTodos.length > 0;
                            if (extra === 0 && !showTodoLine) {
                              return <div key={cell.iso} />;
                            }
                            return (
                              <div key={cell.iso} className="px-1.5 truncate">
                                {extra > 0 ? (
                                  <span className="text-[10px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                                    +{extra}
                                  </span>
                                ) : (
                                  <span
                                    className={`text-[10px] truncate block ${
                                      colTodos[0].checked
                                        ? 'line-through text-[var(--cg-ink-muted)]/45'
                                        : 'text-[var(--cg-ink-muted)]'
                                    }`}
                                  >
                                    {colTodos[0].checked ? '✓' : '○'} {colTodos[0].text}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'semana' && (
            <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] overflow-hidden">
              {/* 7-day header */}
              <div className="grid grid-cols-[54px_repeat(7,1fr)] shrink-0 border-b border-[var(--cg-border)]">
                <div className="py-2" />
                {activeWeekDays.map((cell) => {
                  const selected = cell.iso === selectedIso;
                  const tone =
                    cell.weekday === 0
                      ? 'text-[#F87171]'
                      : cell.weekday === 6
                      ? 'text-[#60A5FA]'
                      : 'text-[var(--cg-ink-muted)]';
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedIso(cell.iso)}
                      className={`py-2 flex flex-col items-center gap-0.5 border-l border-white/[0.04] transition-colors ${
                        selected ? 'bg-[var(--cg-accent)]/[0.08]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <span className={`text-[10px] font-semibold ${tone}`}>
                        {WEEKDAY_SHORT_PT[cell.weekday]}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs tabular-nums ${
                          cell.isToday
                            ? 'bg-[var(--cg-accent)] text-white font-semibold'
                            : 'text-[var(--cg-ink)] font-medium'
                        }`}
                      >
                        {cell.day}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Continuous Multi-day & All-day spanning strip */}
              <div className="grid grid-cols-[54px_1fr] shrink-0 border-b border-[var(--cg-border)] bg-white/[0.015] min-h-[30px]">
                <div className="px-2 py-1 text-[10px] text-[var(--cg-ink-muted)] flex items-center justify-end border-r border-white/[0.04]">
                  Dia
                </div>
                <div className="relative py-1">
                  {/* Subtle day column dividers */}
                  <div className="absolute inset-0 grid grid-cols-7 pointer-events-none">
                    {activeWeekDays.map((cell, idx) => (
                      <div
                        key={cell.iso}
                        className={idx > 0 ? 'border-l border-white/[0.04]' : ''}
                      />
                    ))}
                  </div>
                  {weekBannerLaneCount === 0 ? (
                    <div className="h-[20px]" />
                  ) : (
                    <div className="relative z-10 space-y-1">
                      {Array.from({ length: weekBannerLaneCount }, (_, laneIdx) => {
                        const laneSpans = weekBannerSpans.filter((s) => s.lane === laneIdx);
                        if (laneSpans.length === 0) return null;
                        return (
                          <div key={laneIdx} className="grid grid-cols-7 gap-x-0 h-[20px] items-center">
                            {laneSpans.map((seg) => {
                              const ev = seg.event;
                              const radiusClass =
                                seg.continuesLeft && seg.continuesRight
                                  ? 'rounded-none'
                                  : seg.continuesLeft
                                  ? 'rounded-r-[5px] rounded-l-none'
                                  : seg.continuesRight
                                  ? 'rounded-l-[5px] rounded-r-none'
                                  : 'rounded-[5px]';
                              const marginClass = `${seg.continuesLeft ? 'ml-0' : 'ml-[3px]'} ${
                                seg.continuesRight ? 'mr-0' : 'mr-[3px]'
                              }`;
                              return (
                                <button
                                  key={`${ev.id}_${seg.startCol}`}
                                  type="button"
                                  onClick={() => openEditEventModal(ev)}
                                  onContextMenu={(e) => openEventContextMenu(e, ev)}
                                  style={{
                                    gridRow: 1,
                                    gridColumn: `${seg.startCol + 1} / span ${seg.span}`,
                                    backgroundColor: hexAlpha(ev.color, 0.24),
                                    borderColor: hexAlpha(ev.color, 0.35),
                                  }}
                                  className={`h-[19px] px-1.5 flex items-center gap-1 text-[10px] font-medium text-[var(--cg-ink)] border truncate text-left hover:brightness-110 transition-all ${radiusClass} ${marginClass}`}
                                >
                                  {!seg.continuesLeft && (
                                    <span
                                      className="w-[3px] h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: ev.color }}
                                    />
                                  )}
                                  <span className="truncate">{ev.title}</span>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Hourly grid */}
              <div className="flex-1 min-h-0 overflow-y-auto pb-24">
                <div className="grid grid-cols-[54px_repeat(7,1fr)]">
                  {HOURS.map((hr) => {
                    const hh = `${String(hr).padStart(2, '0')}:00`;
                    return (
                      <div key={hr} className="contents">
                        <div className="h-12 pr-2 pt-0.5 text-right font-mono text-[10px] tabular-nums text-[var(--cg-ink-muted)]/70 border-b border-white/[0.04]">
                          {hh}
                        </div>
                        {activeWeekDays.map((cell) => {
                          const timedEvs = getEventsForDate(data.events, cell.iso).filter(
                            (ev) => !ev.allDay && ev.startTime?.startsWith(String(hr).padStart(2, '0'))
                          );
                          const wd = jsDayToTimetableWeekday(cell.weekday);
                          const slotClasses = wd
                            ? data.timetable.filter((entry) => {
                                const sl = slotMap.get(entry.slotId);
                                return (
                                  entry.day === wd &&
                                  sl &&
                                  !sl.isBreak &&
                                  sl.start.startsWith(String(hr).padStart(2, '0'))
                                );
                              })
                            : [];
                          return (
                            <div
                              key={`${cell.iso}_${hr}`}
                              onClick={() => openNewEventModal(cell.iso, hh)}
                              onContextMenu={(e) => openDayContextMenu(e, cell.iso)}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                const slotKey = `${cell.iso}_${hh}`;
                                if (dropTargetIso !== slotKey) setDropTargetIso(slotKey);
                              }}
                              onDragLeave={() => {
                                const slotKey = `${cell.iso}_${hh}`;
                                if (dropTargetIso === slotKey) setDropTargetIso(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const evId =
                                  e.dataTransfer.getData('text/plain') || draggingEventId;
                                setDropTargetIso(null);
                                setDraggingEventId(null);
                                if (evId) moveEventToDate(evId, cell.iso, hh);
                              }}
                              className={`h-12 border-l border-b border-white/[0.04] p-0.5 space-y-0.5 cursor-pointer overflow-hidden ${
                                dropTargetIso === `${cell.iso}_${hh}`
                                  ? 'bg-[var(--cg-accent)]/20 ring-1 ring-inset ring-[var(--cg-accent)]'
                                  : 'hover:bg-white/[0.03]'
                              }`}
                            >
                              {slotClasses.map((cl) => (
                                <div
                                  key={cl.id}
                                  style={{ backgroundColor: hexAlpha(cl.color, 0.14) }}
                                  className="px-1.5 py-0.5 rounded text-[10px] text-[var(--cg-ink-muted)] truncate"
                                  title={`${cl.subject}${cl.room ? ` · ${cl.room}` : ''}`}
                                >
                                  {cl.subject}
                                </div>
                              ))}
                              {timedEvs.map((ev) => (
                                <button
                                  key={ev.id}
                                  type="button"
                                  draggable
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    e.dataTransfer.setData('text/plain', ev.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                    setDraggingEventId(ev.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggingEventId(null);
                                    setDropTargetIso(null);
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditEventModal(ev);
                                  }}
                                  onContextMenu={(e) => openEventContextMenu(e, ev)}
                                  style={{ backgroundColor: hexAlpha(ev.color, 0.3) }}
                                  className="w-full px-1.5 py-0.5 rounded text-[10px] font-medium text-white truncate text-left cursor-grab active:cursor-grabbing"
                                >
                                  {ev.startTime} {ev.title}
                                </button>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {viewMode === 'lista' && (
            <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] overflow-hidden">
              {/* Interactive 7-day selector strip for Agenda Diária */}
              <div className="shrink-0 grid grid-cols-7 border-b border-[var(--cg-border)] bg-white/[0.015]">
                {activeWeekDays.map((cell) => {
                  const selected = cell.iso === selectedIso;
                  const dayCount = getEventsForDate(data.events, cell.iso).length;
                  const tone =
                    cell.weekday === 0
                      ? 'text-[#F87171]'
                      : cell.weekday === 6
                      ? 'text-[#60A5FA]'
                      : 'text-[var(--cg-ink-muted)]';
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => {
                        setSelectedIso(cell.iso);
                        setCursorYear(cell.year);
                        setCursorMonth(cell.monthIndex);
                      }}
                      className={`py-2.5 flex flex-col items-center gap-1 transition-colors ${
                        selected
                          ? 'bg-[var(--cg-accent)]/[0.1] border-b-2 border-[var(--cg-accent)]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <span className={`text-[10px] font-semibold ${tone}`}>
                        {WEEKDAY_SHORT_PT[cell.weekday]}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs tabular-nums ${
                          cell.isToday
                            ? 'bg-[var(--cg-accent)] text-white font-semibold'
                            : selected
                            ? 'bg-[var(--cg-surface-soft)] text-[var(--cg-ink)] font-semibold'
                            : 'text-[var(--cg-ink)] font-medium'
                        }`}
                      >
                        {cell.day}
                      </span>
                      <span className="h-1 flex items-center gap-0.5">
                        {dayCount > 0 && (
                          <span className="w-1 h-1 rounded-full bg-[var(--cg-accent)]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Focused Agenda Diária + Month Summary */}
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
                <div className="max-w-3xl mx-auto space-y-6">
                  {/* Selected Day Focus Block */}
                  <div className="rounded-xl border border-[var(--cg-border)] bg-[var(--cg-bg)]/45 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--cg-ink-muted)]">
                          Agenda Diária{selectedIso === todayIso ? ' · Hoje' : ''}
                        </div>
                        <h2 className="font-editorial text-lg font-semibold text-[var(--cg-ink)]">
                          {formatDateHeaderPt(selectedIso)}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewEventModal(selectedIso)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--cg-accent)] text-white hover:bg-[var(--cg-accent-hover)] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Novo evento</span>
                      </button>
                    </div>

                    {selectedDayEvents.length === 0 &&
                    selectedDayClasses.length === 0 &&
                    selectedDayTodos.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[var(--cg-ink-muted)]">
                        Dia livre — nenhum compromisso, aula ou tarefa agendada.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedDayEvents.map((ev) => {
                          const badge = getCountdownBadge(ev, todayIso);
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => openEditEventModal(ev)}
                              onContextMenu={(e) => openEventContextMenu(e, ev)}
                              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[var(--cg-surface-soft)] hover:bg-white/[0.06] transition-colors text-left"
                            >
                              <span
                                className="w-1 h-8 rounded-full shrink-0"
                                style={{ backgroundColor: ev.color }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-sm font-medium text-[var(--cg-ink)] truncate">
                                    {ev.sticker ? `${ev.sticker} ` : ''}
                                    {ev.title}
                                  </span>
                                  {badge && (
                                    <span
                                      className={`shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${badge.toneClass}`}
                                    >
                                      {badge.label}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[var(--cg-ink-muted)] truncate">
                                  {ev.allDay
                                    ? 'Dia todo'
                                    : `${ev.startTime || ''}${ev.endTime ? ` – ${ev.endTime}` : ''}`}
                                  {ev.category !== 'evento'
                                    ? ` · ${CALENDAR_CATEGORY_LABELS[ev.category]}`
                                    : ''}
                                  {ev.subject ? ` · ${ev.subject}` : ''}
                                  {ev.location ? ` · ${ev.location}` : ''}
                                </div>
                              </div>
                            </button>
                          );
                        })}

                        {selectedDayClasses.length > 0 && (
                          <div className="pt-2 space-y-1">
                            <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--cg-ink-muted)]">
                              Aulas do dia
                            </div>
                            <div className="grid sm:grid-cols-2 gap-1.5">
                              {selectedDayClasses.map((cl) => {
                                const sl = slotMap.get(cl.slotId);
                                const prof = cl.professorId ? profMap.get(cl.professorId) : undefined;
                                return (
                                  <div
                                    key={cl.id}
                                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.025] border border-white/[0.05]"
                                  >
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: cl.color }}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-medium text-[var(--cg-ink)] truncate">
                                        {cl.subject}
                                      </div>
                                      <div className="text-[10.5px] font-mono tabular-nums text-[var(--cg-ink-muted)] truncate">
                                        {sl ? `${sl.start}–${sl.end}` : ''}
                                        {cl.room ? ` · ${cl.room}` : ''}
                                        {prof ? ` · ${prof.name}` : ''}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {selectedDayTodos.length > 0 && (
                          <div className="pt-2 space-y-1">
                            <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--cg-ink-muted)]">
                              Afazeres do dia
                            </div>
                            {selectedDayTodos.map((td) => (
                              <button
                                key={td.id}
                                type="button"
                                onClick={() => toggleTodo(td.id)}
                                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-white/[0.04] transition-colors text-left"
                              >
                                <span
                                  className={`w-4 h-4 rounded-md border inline-flex items-center justify-center shrink-0 ${
                                    td.checked
                                      ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                                      : 'border-[var(--cg-border)]'
                                  }`}
                                >
                                  {td.checked && <Check className="w-3 h-3" />}
                                </span>
                                <span
                                  className={`text-xs truncate ${
                                    td.checked
                                      ? 'line-through text-[var(--cg-ink-muted)]'
                                      : 'text-[var(--cg-ink)]'
                                  }`}
                                >
                                  {td.text}
                                </span>
                                {td.subject && (
                                  <span className="ml-auto text-[11px] text-[var(--cg-ink-muted)] shrink-0">
                                    {td.subject}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Full month agenda feed below */}
                  {monthAgendaGroups.length > 0 && (
                    <div className="space-y-4">
                      <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--cg-ink-muted)]">
                        Agenda de {MONTH_NAMES_PT[cursorMonth]}
                      </div>
                      {monthAgendaGroups.map(([iso, group]) => {
                        const p = parseIsoDate(iso);
                        const isToday = iso === todayIso;
                        const isSelected = iso === selectedIso;
                        return (
                          <div
                            key={iso}
                            className="flex gap-4 pb-4 border-b border-white/[0.05] last:border-b-0"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedIso(iso)}
                              className="w-14 shrink-0 text-center pt-0.5"
                            >
                              <div className="text-[10px] font-medium text-[var(--cg-ink-muted)]">
                                {WEEKDAY_SHORT_PT[p.weekday]}
                              </div>
                              <div
                                className={`mx-auto mt-0.5 w-8 h-8 rounded-full inline-flex items-center justify-center text-sm font-semibold tabular-nums ${
                                  isToday
                                    ? 'bg-[var(--cg-accent)] text-white'
                                    : isSelected
                                    ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                                    : 'text-[var(--cg-ink)]'
                                }`}
                              >
                                {p.day}
                              </div>
                            </button>
                            <div className="flex-1 min-w-0 space-y-1.5">
                              {group.events.map((ev) => {
                                const badge = getCountdownBadge(ev, todayIso);
                                return (
                                  <button
                                    key={ev.id}
                                    type="button"
                                    onClick={() => openEditEventModal(ev)}
                                    onContextMenu={(e) => openEventContextMenu(e, ev)}
                                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl bg-[var(--cg-surface-soft)] hover:bg-white/[0.06] transition-colors text-left"
                                  >
                                    <span
                                      className="w-1 h-7 rounded-full shrink-0"
                                      style={{ backgroundColor: ev.color }}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-sm font-medium text-[var(--cg-ink)] truncate">
                                          {ev.sticker ? `${ev.sticker} ` : ''}
                                          {ev.title}
                                        </span>
                                        {badge && (
                                          <span
                                            className={`shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${badge.toneClass}`}
                                          >
                                            {badge.label}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-[var(--cg-ink-muted)] truncate">
                                        {ev.allDay
                                          ? 'Dia todo'
                                          : `${ev.startTime || ''}${ev.endTime ? ` – ${ev.endTime}` : ''}`}
                                        {ev.subject ? ` · ${ev.subject}` : ''}
                                        {ev.location ? ` · ${ev.location}` : ''}
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}
                              {group.todos.map((td) => (
                                <button
                                  key={td.id}
                                  type="button"
                                  onClick={() => toggleTodo(td.id)}
                                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl hover:bg-white/[0.04] transition-colors text-left"
                                >
                                  <span
                                    className={`w-4 h-4 rounded-md border inline-flex items-center justify-center shrink-0 ${
                                      td.checked
                                        ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                                        : 'border-[var(--cg-border)]'
                                    }`}
                                  >
                                    {td.checked && <Check className="w-3 h-3" />}
                                  </span>
                                  <span
                                    className={`text-xs truncate ${
                                      td.checked
                                        ? 'line-through text-[var(--cg-ink-muted)]'
                                        : 'text-[var(--cg-ink)]'
                                    }`}
                                  >
                                    {td.text}
                                  </span>
                                  {td.subject && (
                                    <span className="ml-auto text-[11px] text-[var(--cg-ink-muted)] shrink-0">
                                      {td.subject}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Samsung-inspired Right Day Agenda Sheet */}
        {sheetOpen && (
          <CollapsibleInspectorPanel title="Detalhes do Dia" side="right" widthClass="w-80" storageKey="odira_panel_cal_day"><div className="flex flex-col h-full">
            <div className="px-4 pt-4 pb-3 border-b border-[var(--cg-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-editorial text-lg font-semibold text-[var(--cg-ink)] truncate">
                  {formatDateHeaderPt(selectedIso)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]">
                  {selectedDayEvents.length} · {selectedDayTodos.length}
                  {selectedDayClasses.length > 0 ? ` · ${selectedDayClasses.length} aulas` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => openNewEventModal(selectedIso)}
                title="Evento detalhado"
                aria-label="Criar evento detalhado neste dia"
                className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-4">
              {/* Day Events */}
              <div className="space-y-1.5">
                {selectedDayEvents.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[var(--cg-ink-muted)]">—</div>
                ) : (
                  selectedDayEvents.map((ev) => {
                    const prof = ev.professorId ? profMap.get(ev.professorId) : undefined;
                    const badge = getCountdownBadge(ev, todayIso);
                    return (
                      <div
                        key={ev.id}
                        onClick={() => openEditEventModal(ev)}
                        onContextMenu={(e) => openEventContextMenu(e, ev)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') openEditEventModal(ev);
                        }}
                        className="group flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--cg-surface-soft)] hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <span
                          className="w-1 self-stretch rounded-full shrink-0 mt-0.5"
                          style={{ backgroundColor: ev.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-medium text-[var(--cg-ink)] truncate">
                              {ev.sticker ? `${ev.sticker} ` : ''}
                              {ev.title}
                            </span>
                            {badge && (
                              <span
                                className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-semibold border ${badge.toneClass}`}
                              >
                                {badge.label}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--cg-ink-muted)] truncate">
                            {ev.allDay
                              ? ev.endDate && ev.endDate > ev.date
                                ? `${formatDateShortPt(ev.date)} – ${formatDateShortPt(ev.endDate)}`
                                : 'Dia todo'
                              : `${ev.startTime || ''}${ev.endTime ? ` – ${ev.endTime}` : ''}`}
                            {ev.category !== 'evento'
                              ? ` · ${CALENDAR_CATEGORY_LABELS[ev.category]}`
                              : ''}
                          </div>
                          {(ev.location || ev.subject || prof) && (
                            <div className="mt-0.5 text-[11px] text-[var(--cg-ink-muted)]/80 truncate flex items-center gap-1">
                              {ev.location && (
                                <span className="inline-flex items-center gap-0.5 truncate">
                                  <MapPin className="w-2.5 h-2.5 shrink-0" />
                                  {ev.location}
                                </span>
                              )}
                              {ev.subject && <span>{ev.location ? '· ' : ''}{ev.subject}</span>}
                              {prof && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenProfessor(prof.id);
                                  }}
                                  className="hover:text-[var(--cg-accent-text)] underline-offset-2 hover:underline"
                                >
                                  · {prof.name}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteEvent(ev.id);
                          }}
                          title="Excluir"
                          aria-label={`Excluir ${ev.title}`}
                          className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 p-1 text-[var(--cg-ink-muted)] hover:text-[#FCA5A5] rounded transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Day Due Todos */}
              {selectedDayTodos.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06] space-y-1">
                  <div className="text-[11px] font-medium text-[var(--cg-ink-muted)] mb-1.5">
                    Afazeres
                  </div>
                  {selectedDayTodos.map((td) => (
                    <button
                      key={td.id}
                      type="button"
                      onClick={() => toggleTodo(td.id)}
                      className="w-full flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-white/[0.04] text-left transition-colors"
                    >
                      <span
                        className={`w-4 h-4 rounded border inline-flex items-center justify-center shrink-0 ${
                          td.checked
                            ? 'bg-[var(--cg-accent)] border-[var(--cg-accent)] text-white'
                            : 'border-[var(--cg-border)]'
                        }`}
                      >
                        {td.checked && <Check className="w-2.5 h-2.5" />}
                      </span>
                      <span
                        className={`text-xs truncate ${
                          td.checked
                            ? 'line-through text-[var(--cg-ink-muted)]'
                            : 'text-[var(--cg-ink)]'
                        }`}
                      >
                        {td.text}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Auto-linked Mon–Fri Classes */}
              {selectedDayClasses.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowClassesOnSheet((v) => !v)}
                      className="text-[11px] font-medium text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                    >
                      Aulas ({selectedDayClasses.length})
                    </button>
                    <button
                      type="button"
                      onClick={onOpenTimetable}
                      title="Abrir tabela de horários"
                      aria-label="Abrir tabela de horários"
                      className="text-[11px] text-[var(--cg-ink-muted)] hover:text-[var(--cg-accent-text)]"
                    >
                      <Clock className="w-3 h-3" />
                    </button>
                  </div>
                  {showClassesOnSheet &&
                    selectedDayClasses.map((cl) => {
                      const sl = slotMap.get(cl.slotId);
                      const prof = cl.professorId ? profMap.get(cl.professorId) : undefined;
                      return (
                        <div
                          key={cl.id}
                          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-white/[0.025]"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: cl.color }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs text-[var(--cg-ink)] truncate">
                              {cl.subject}
                            </div>
                            <div className="text-[10.5px] font-mono tabular-nums text-[var(--cg-ink-muted)] truncate">
                              {sl ? `${sl.start}–${sl.end}` : ''}
                              {cl.room ? ` · ${cl.room}` : ''}
                              {prof ? ` · ${prof.name}` : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Instant Samsung-style Quick-Add Footer */}
            <form
              onSubmit={addQuickEvent}
              className="p-3 border-t border-[var(--cg-border)] space-y-2 bg-[var(--cg-surface)]"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder={`Evento em ${formatDateShortPt(selectedIso)}...`}
                  aria-label="Adicionar evento rápido"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                />
                <button
                  type="submit"
                  title="Adicionar evento"
                  aria-label="Adicionar evento rápido"
                  className="w-7 h-7 inline-flex items-center justify-center rounded-xl text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 px-0.5">
                {CALENDAR_EVENT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setQuickColor(c.hex)}
                    title={c.label}
                    aria-label={c.label}
                    style={{ backgroundColor: c.hex }}
                    className={`w-3.5 h-3.5 rounded-full transition-transform ${
                      quickColor === c.hex
                        ? 'scale-125 ring-2 ring-white/80 ring-offset-1 ring-offset-[var(--cg-surface)]'
                        : 'opacity-55 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </form>
          </div></CollapsibleInspectorPanel>
        )}
      </div>

      {/* Full Event Create/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/55 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveEvent}
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? 'Editar evento' : 'Novo evento'}
            className="w-full max-w-md bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-2xl shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--cg-ink)]">
                {editingId ? 'Evento' : 'Novo evento'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                title="Fechar"
                aria-label="Fechar"
                className="p-1 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <input
                type="text"
                autoFocus
                value={fTitle}
                onChange={(e) => {
                  setFTitle(e.target.value);
                  setFError('');
                }}
                placeholder="Título"
                aria-label="Título do evento"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
              {fError && <p className="mt-1 text-xs text-[#FCA5A5]">{fError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[var(--cg-ink-muted)] mb-1">Início</label>
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--cg-ink-muted)] mb-1">
                  Término
                </label>
                <input
                  type="date"
                  value={fEndDate}
                  min={fDate}
                  onChange={(e) => setFEndDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--cg-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={fAllDay}
                  onChange={(e) => setFAllDay(e.target.checked)}
                  className="rounded accent-[var(--cg-accent)]"
                />
                Dia todo
              </label>
              {!fAllDay && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={fStartTime}
                    onChange={(e) => setFStartTime(e.target.value)}
                    aria-label="Hora de início"
                    className="px-2 py-1 text-xs font-mono rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  />
                  <span className="text-xs text-[var(--cg-ink-muted)]">–</span>
                  <input
                    type="time"
                    value={fEndTime}
                    onChange={(e) => setFEndTime(e.target.value)}
                    aria-label="Hora de término"
                    className="px-2 py-1 text-xs font-mono rounded-lg bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={fCategory}
                onChange={(e) => setFCategory(e.target.value as CalendarEventCategory)}
                aria-label="Categoria"
                className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              >
                {(Object.keys(CALENDAR_CATEGORY_LABELS) as CalendarEventCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CALENDAR_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={fSubject}
                onChange={(e) => setFSubject(e.target.value)}
                placeholder="Matéria"
                aria-label="Matéria"
                className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={fLocation}
                onChange={(e) => setFLocation(e.target.value)}
                placeholder="Local / Sala"
                aria-label="Local"
                className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />

              <select
                value={fProfId}
                onChange={(e) => setFProfId(e.target.value)}
                aria-label="Professor"
                className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              >
                <option value="">Professor —</option>
                {data.professors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Color & optional sticker row */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                {CALENDAR_EVENT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setFColor(c.hex)}
                    title={c.label}
                    aria-label={c.label}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded-full transition-transform ${
                      fColor === c.hex
                        ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[var(--cg-surface)]'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-0.5">
                {STICKER_PRESETS.slice(0, 6).map((st) => (
                  <button
                    key={st || 'none'}
                    type="button"
                    onClick={() => setFSticker(st)}
                    title={st ? `Marcador ${st}` : 'Sem marcador'}
                    aria-label={st ? `Marcador ${st}` : 'Sem marcador'}
                    className={`w-6 h-6 text-[11px] rounded-md transition-colors ${
                      fSticker === st
                        ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]'
                        : 'text-[var(--cg-ink-muted)] hover:bg-white/[0.06]'
                    }`}
                  >
                    {st || '·'}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={fNotes}
              onChange={(e) => setFNotes(e.target.value)}
              placeholder="Notas"
              aria-label="Notas"
              className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)] resize-none"
            />

            <div className="flex items-center justify-between pt-2 border-t border-[var(--cg-border)]">
              {editingId ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteEvent(editingId);
                    setModalOpen(false);
                  }}
                  title="Excluir evento"
                  aria-label="Excluir evento"
                  className="p-2 text-[#FCA5A5] hover:bg-[#EF4444]/15 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] rounded-xl transition-colors"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
