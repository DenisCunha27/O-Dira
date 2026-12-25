import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Clock,
  Coffee,
  Copy,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  TIMETABLE_WEEKDAYS,
  type CalendarWorkspaceData,
  type TimetableEntry,
  type TimetableSlot,
  type TimetableWeekday,
} from '../../../../../core/types/vault';
import {
  CALENDAR_EVENT_COLORS,
  computeSlotDurationMinutes,
  formatTimeMinutes,
  jsDayToTimetableWeekday,
  pad2,
} from '../../../../../shared/utils/calendarLogic';
import { generateId } from '../../../../../shared/utils/vaultLogic';
import { useContextMenu } from '../../../../../shared/ui/ContextMenu';

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const n = parseInt(clean, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const WEEKDAY_ORDER: TimetableWeekday[] = ['seg', 'ter', 'qua', 'qui', 'sex'];

interface LiveClassInfo {
  entry: TimetableEntry;
  slot: TimetableSlot;
  isToday: boolean;
  minutesUntilStart: number;
  minutesRemaining: number;
}

interface TimetableViewProps {
  data: CalendarWorkspaceData;
  onUpdateData: (updater: (prev: CalendarWorkspaceData) => CalendarWorkspaceData) => void;
  onOpenProfessor: (profId: string) => void;
  onCreateStudyDocForSubject: (subject: string, profId?: string) => void;
  externalCreateTrigger?: number;
}

export function TimetableView({
  data,
  onUpdateData,
  onOpenProfessor,
  onCreateStudyDocForSubject,
  externalCreateTrigger,
}: TimetableViewProps) {
  const { openMenu } = useContextMenu();
  const [now, setNow] = useState<Date>(() => new Date());

  // Live 1-minute ticker for current weekday & local HH:MM detection
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const todayJsDay = now.getDay();
  const currentWeekday = jsDayToTimetableWeekday(todayJsDay);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const currentTimeLabel = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

  // Entry editor modal
  const [entryModal, setEntryModal] = useState<{
    day: TimetableWeekday;
    slotId: string;
    existing?: TimetableEntry;
  } | null>(null);
  const [eSubject, setESubject] = useState('');
  const [eRoom, setERoom] = useState('');
  const [eProfId, setEProfId] = useState('');
  const [eColor, setEColor] = useState(CALENDAR_EVENT_COLORS[0].hex);
  const [eNotes, setENotes] = useState('');
  const [eError, setEError] = useState('');

  // Slot editor modal
  const [slotModal, setSlotModal] = useState<{ existing?: TimetableSlot } | null>(null);
  const [sStart, setSStart] = useState('13:30');
  const [sEnd, setSEnd] = useState('14:20');
  const [sLabel, setSLabel] = useState('');
  const [sIsBreak, setSIsBreak] = useState(false);

  const [lastTrigger, setLastTrigger] = useState(externalCreateTrigger || 0);
  if (externalCreateTrigger && externalCreateTrigger !== lastTrigger) {
    setLastTrigger(externalCreateTrigger);
    const firstSlot = data.timeSlots.find((s) => !s.isBreak);
    if (firstSlot) {
      setEntryModal({ day: 'seg', slotId: firstSlot.id });
      setESubject('');
      setERoom('');
      setEProfId('');
      setEColor(CALENDAR_EVENT_COLORS[0].hex);
      setENotes('');
      setEError('');
    } else {
      setSlotModal({});
      setSStart('07:30');
      setSEnd('08:20');
      setSLabel('');
      setSIsBreak(false);
    }
  }

  const profMap = useMemo(
    () => new Map(data.professors.map((p) => [p.id, p])),
    [data.professors]
  );

  const slotMap = useMemo(
    () => new Map(data.timeSlots.map((s) => [s.id, s])),
    [data.timeSlots]
  );

  const entryLookup = useMemo(() => {
    const m = new Map<string, TimetableEntry>();
    for (const item of data.timetable) {
      m.set(`${item.day}__${item.slotId}`, item);
    }
    return m;
  }, [data.timetable]);

  const liveSchedule = useMemo(() => {
    let activeSlotId: string | null = null;
    if (currentWeekday) {
      for (const sl of data.timeSlots) {
        const sMin = formatTimeMinutes(sl.start);
        const eMin = formatTimeMinutes(sl.end);
        if (currentMinutes >= sMin && currentMinutes < eMin) {
          activeSlotId = sl.id;
          break;
        }
      }
    }

    let currentClass: LiveClassInfo | null = null;
    let nextClass: LiveClassInfo | null = null;

    if (currentWeekday) {
      const todayEntries = data.timetable
        .filter((e) => e.day === currentWeekday)
        .map((entry) => ({ entry, slot: slotMap.get(entry.slotId) }))
        .filter(
          (item): item is { entry: TimetableEntry; slot: TimetableSlot } =>
            Boolean(item.slot && !item.slot.isBreak)
        )
        .sort((a, b) => formatTimeMinutes(a.slot.start) - formatTimeMinutes(b.slot.start));

      for (const item of todayEntries) {
        const sMin = formatTimeMinutes(item.slot.start);
        const eMin = formatTimeMinutes(item.slot.end);
        if (currentMinutes >= sMin && currentMinutes < eMin) {
          currentClass = {
            entry: item.entry,
            slot: item.slot,
            isToday: true,
            minutesUntilStart: 0,
            minutesRemaining: Math.max(1, eMin - currentMinutes),
          };
        } else if (!nextClass && sMin > currentMinutes) {
          nextClass = {
            entry: item.entry,
            slot: item.slot,
            isToday: true,
            minutesUntilStart: sMin - currentMinutes,
            minutesRemaining: 0,
          };
        }
      }
    }

    // If no more classes today (or weekend), find the earliest scheduled class on the next weekday
    if (!nextClass && data.timetable.length > 0) {
      const startDayIdx = currentWeekday ? WEEKDAY_ORDER.indexOf(currentWeekday) : -1;
      for (let offset = 1; offset <= 5; offset++) {
        const day = WEEKDAY_ORDER[(startDayIdx + offset + 5) % 5];
        const dayEntries = data.timetable
          .filter((e) => e.day === day)
          .map((entry) => ({ entry, slot: slotMap.get(entry.slotId) }))
          .filter(
            (item): item is { entry: TimetableEntry; slot: TimetableSlot } =>
              Boolean(item.slot && !item.slot.isBreak)
          )
          .sort((a, b) => formatTimeMinutes(a.slot.start) - formatTimeMinutes(b.slot.start));
        if (dayEntries.length > 0) {
          nextClass = {
            entry: dayEntries[0].entry,
            slot: dayEntries[0].slot,
            isToday: false,
            minutesUntilStart: 0,
            minutesRemaining: 0,
          };
          break;
        }
      }
    }

    return { activeSlotId, currentClass, nextClass };
  }, [currentMinutes, currentWeekday, data.timeSlots, data.timetable, slotMap]);

  const subjectSummary = useMemo(() => {
    const acc = new Map<string, { color: string; count: number; minutes: number }>();
    for (const item of data.timetable) {
      const sl = slotMap.get(item.slotId);
      if (!sl || sl.isBreak) continue;
      const key = item.subject.trim();
      if (!key) continue;
      const cur = acc.get(key) || { color: item.color, count: 0, minutes: 0 };
      cur.count += 1;
      cur.minutes += computeSlotDurationMinutes(sl);
      acc.set(key, cur);
    }
    return Array.from(acc.entries()).sort((a, b) => b[1].count - a[1].count);
  }, [data.timetable, slotMap]);

  const totalWeeklyMinutes = subjectSummary.reduce((sum, [, s]) => sum + s.minutes, 0);
  const totalWeeklyHoursLabel = `${(totalWeeklyMinutes / 60).toFixed(totalWeeklyMinutes % 60 === 0 ? 0 : 1)}h`;

  const openCellEditor = (day: TimetableWeekday, slotId: string) => {
    const existing = entryLookup.get(`${day}__${slotId}`);
    setEntryModal({ day, slotId, existing });
    setESubject(existing?.subject || '');
    setERoom(existing?.room || '');
    setEProfId(existing?.professorId || '');
    setEColor(existing?.color || CALENDAR_EVENT_COLORS[0].hex);
    setENotes(existing?.notes || '');
    setEError('');
  };

  const handleSaveEntry = (e: FormEvent) => {
    e.preventDefault();
    if (!entryModal) return;
    if (!eSubject.trim()) {
      setEError('Informe a matéria.');
      return;
    }
    const nowIso = new Date().toISOString();
    const payload: TimetableEntry = {
      id: entryModal.existing?.id || generateId('tt'),
      day: entryModal.day,
      slotId: entryModal.slotId,
      subject: eSubject.trim(),
      room: eRoom.trim() || undefined,
      professorId: eProfId || undefined,
      color: eColor,
      notes: eNotes.trim() || undefined,
      createdAt: entryModal.existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({
      ...prev,
      timetable: [
        ...prev.timetable.filter(
          (x) => !(x.day === payload.day && x.slotId === payload.slotId)
        ),
        payload,
      ],
    }));
    setEntryModal(null);
  };

  const clearCell = (day: TimetableWeekday, slotId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      timetable: prev.timetable.filter((x) => !(x.day === day && x.slotId === slotId)),
    }));
  };

  const copyEntryToDay = (entry: TimetableEntry, targetDay: TimetableWeekday) => {
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => ({
      ...prev,
      timetable: [
        ...prev.timetable.filter(
          (x) => !(x.day === targetDay && x.slotId === entry.slotId)
        ),
        { ...entry, id: generateId('tt'), day: targetDay, createdAt: nowIso, updatedAt: nowIso },
      ],
    }));
  };

  const openSlotEditor = (existing?: TimetableSlot, defaultBreak = false) => {
    setSlotModal({ existing });
    if (existing) {
      setSStart(existing.start);
      setSEnd(existing.end);
      setSLabel(existing.label || '');
      setSIsBreak(Boolean(existing.isBreak));
    } else {
      const last = data.timeSlots[data.timeSlots.length - 1];
      const nextStart = last?.end || '07:30';
      const [hh, mm] = nextStart.split(':').map(Number);
      const dur = defaultBreak ? 20 : 50;
      const endTotal = Math.min(23 * 60 + 55, (hh || 7) * 60 + (mm || 30) + dur);
      const nextEnd = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(
        endTotal % 60
      ).padStart(2, '0')}`;
      setSStart(nextStart);
      setSEnd(nextEnd);
      setSLabel(defaultBreak ? 'Intervalo' : '');
      setSIsBreak(defaultBreak);
    }
  };

  const handleSaveSlot = (e: FormEvent) => {
    e.preventDefault();
    if (!slotModal) return;
    const nowIso = new Date().toISOString();
    const payload: TimetableSlot = {
      id: slotModal.existing?.id || generateId('slot'),
      start: sStart || '08:00',
      end: sEnd || '08:50',
      label: sLabel.trim() || (sIsBreak ? 'Intervalo' : undefined),
      isBreak: sIsBreak || undefined,
      createdAt: slotModal.existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    onUpdateData((prev) => ({
      ...prev,
      timeSlots: slotModal.existing
        ? prev.timeSlots.map((s) => (s.id === slotModal.existing!.id ? payload : s))
        : [...prev.timeSlots, payload],
    }));
    setSlotModal(null);
  };

  const deleteSlot = (slotId: string) => {
    onUpdateData((prev) => ({
      ...prev,
      timeSlots: prev.timeSlots.filter((s) => s.id !== slotId),
      timetable: prev.timetable.filter((t) => t.slotId !== slotId),
    }));
  };

  const moveSlot = (slotId: string, delta: -1 | 1) => {
    onUpdateData((prev) => {
      const idx = prev.timeSlots.findIndex((s) => s.id === slotId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= prev.timeSlots.length) return prev;
      const next = [...prev.timeSlots];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, timeSlots: next };
    });
  };

  return (
    <div className="h-full overflow-y-auto bg-transparent">
      <div className="max-w-6xl mx-auto px-6 py-7 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <h1 className="font-editorial text-2xl font-semibold text-[var(--cg-ink)] tracking-tight">
              Horários
            </h1>
            <span className="font-mono text-xs tabular-nums text-[var(--cg-ink-muted)]">
              {data.timetable.length} aulas · {totalWeeklyHoursLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              title="Horário local detectado automaticamente"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[11px] font-mono tabular-nums text-[var(--cg-ink-muted)]"
            >
              <Clock className="w-3 h-3 text-[var(--cg-accent-text)]" />
              <span>
                {currentWeekday
                  ? TIMETABLE_WEEKDAYS.find((w) => w.id === currentWeekday)?.short
                  : 'Fim de sem.'}{' '}
                · {currentTimeLabel}
              </span>
            </span>

            <button
              type="button"
              onClick={() => openSlotEditor(undefined, true)}
              title="Adicionar intervalo"
              aria-label="Adicionar intervalo"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] hover:border-[var(--cg-accent)] transition-colors"
            >
              <Coffee className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => openSlotEditor(undefined, false)}
              title="Adicionar horário"
              aria-label="Adicionar horário"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xl text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Aula Atual (Agora) & Próxima Aula Banner */}
        {(liveSchedule.currentClass || liveSchedule.nextClass) && (
          <div className="grid sm:grid-cols-2 gap-3">
            {liveSchedule.currentClass && (() => {
              const cur = liveSchedule.currentClass;
              const curProf = cur.entry.professorId ? profMap.get(cur.entry.professorId) : undefined;
              return (
                <div className="rounded-2xl border border-[var(--cg-accent)]/50 bg-[var(--cg-accent)]/[0.08] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="inline-flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--cg-accent)] opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--cg-accent)]" />
                      </span>
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--cg-accent-text)]">
                        Aula Atual · Agora
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-[var(--cg-ink-muted)]">
                        faltam {cur.minutesRemaining} min
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[var(--cg-ink)] truncate">
                      {cur.entry.subject}
                    </div>
                    <div className="text-xs text-[var(--cg-ink-muted)] truncate flex items-center gap-1.5">
                      <span className="font-mono tabular-nums">
                        {cur.slot.start}–{cur.slot.end}
                      </span>
                      {cur.entry.room && <span>· {cur.entry.room}</span>}
                      {curProf && (
                        <button
                          type="button"
                          onClick={() => onOpenProfessor(curProf.id)}
                          className="text-[var(--cg-accent-text)] hover:underline underline-offset-2 truncate"
                        >
                          · {curProf.name}
                        </button>
                      )}
                    </div>
                  </div>
                  <span
                    className="w-2.5 h-10 rounded-full shrink-0"
                    style={{ backgroundColor: cur.entry.color }}
                  />
                </div>
              );
            })()}

            {liveSchedule.nextClass && (() => {
              const nxt = liveSchedule.nextClass;
              const nxtProf = nxt.entry.professorId ? profMap.get(nxt.entry.professorId) : undefined;
              const dayMeta = TIMETABLE_WEEKDAYS.find((w) => w.id === nxt.entry.day);
              return (
                <div
                  className={`rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] px-4 py-3 flex items-center justify-between gap-3 ${
                    !liveSchedule.currentClass ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="inline-flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-300">
                        Próxima Aula
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-[var(--cg-ink-muted)]">
                        {nxt.isToday
                          ? nxt.minutesUntilStart < 60
                            ? `em ${nxt.minutesUntilStart} min`
                            : `hoje às ${nxt.slot.start}`
                          : `${dayMeta?.full || nxt.entry.day} às ${nxt.slot.start}`}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[var(--cg-ink)] truncate">
                      {nxt.entry.subject}
                    </div>
                    <div className="text-xs text-[var(--cg-ink-muted)] truncate flex items-center gap-1.5">
                      <span className="font-mono tabular-nums">
                        {nxt.slot.start}–{nxt.slot.end}
                      </span>
                      {nxt.entry.room && <span>· {nxt.entry.room}</span>}
                      {nxtProf && (
                        <button
                          type="button"
                          onClick={() => onOpenProfessor(nxtProf.id)}
                          className="hover:text-[var(--cg-accent-text)] hover:underline underline-offset-2 truncate"
                        >
                          · {nxtProf.name}
                        </button>
                      )}
                    </div>
                  </div>
                  <span
                    className="w-2.5 h-10 rounded-full shrink-0 opacity-85"
                    style={{ backgroundColor: nxt.entry.color }}
                  />
                </div>
              );
            })()}
          </div>
        )}

        {/* Mon–Fri Schedule Grid */}
        <div className="rounded-2xl bg-[var(--cg-surface)] border border-[var(--cg-border)] overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[820px] border-collapse table-fixed">
            <thead>
              <tr className="border-b border-[var(--cg-border)]">
                <th className="w-24 sm:w-28 px-3 py-3 text-left text-[11px] font-medium text-[var(--cg-ink-muted)]">
                  Horário
                </th>
                {TIMETABLE_WEEKDAYS.map((wd) => {
                  const isToday = wd.jsDay === todayJsDay;
                  return (
                    <th
                      key={wd.id}
                      className={`px-2.5 sm:px-3 py-3 text-left text-xs font-semibold border-l border-white/[0.05] ${
                        isToday
                          ? 'text-[var(--cg-accent-text)] bg-[var(--cg-accent)]/[0.08]'
                          : 'text-[var(--cg-ink)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span className="truncate">{wd.full}</span>
                        {isToday && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-mono font-semibold bg-[var(--cg-accent)] text-white whitespace-nowrap shrink-0">
                            Hoje
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {data.timeSlots.map((slot, sIdx) => {
                const isSlotLiveNow = liveSchedule.activeSlotId === slot.id;
                if (slot.isBreak) {
                  return (
                    <tr
                      key={slot.id}
                      onContextMenu={(e) =>
                        openMenu(
                          e,
                          [
                            {
                              id: 'sl_ed',
                              label: 'Editar intervalo',
                              onSelect: () => openSlotEditor(slot),
                            },
                            {
                              id: 'sl_up',
                              label: 'Mover para cima',
                              icon: <ArrowUp className="w-3.5 h-3.5" />,
                              disabled: sIdx === 0,
                              onSelect: () => moveSlot(slot.id, -1),
                            },
                            {
                              id: 'sl_dn',
                              label: 'Mover para baixo',
                              icon: <ArrowDown className="w-3.5 h-3.5" />,
                              disabled: sIdx === data.timeSlots.length - 1,
                              onSelect: () => moveSlot(slot.id, 1),
                            },
                            { type: 'divider', id: 'sl_d' },
                            {
                              id: 'sl_rm',
                              label: 'Remover linha',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              danger: true,
                              onSelect: () => deleteSlot(slot.id),
                            },
                          ],
                          `${slot.start} – ${slot.end}`
                        )
                      }
                      className={isSlotLiveNow ? 'bg-[var(--cg-accent)]/[0.08]' : 'bg-white/[0.015]'}
                    >
                      <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-[var(--cg-ink-muted)]">
                        <button
                          type="button"
                          onClick={() => openSlotEditor(slot)}
                          title="Editar horário"
                          className="hover:text-[var(--cg-ink)] text-left"
                        >
                          {slot.start} – {slot.end}
                        </button>
                      </td>
                      <td
                        colSpan={5}
                        className="px-3 py-2 text-center text-[11px] text-[var(--cg-ink-muted)] border-l border-white/[0.05]"
                      >
                        <button
                          type="button"
                          onClick={() => openSlotEditor(slot)}
                          className="inline-flex items-center gap-2 hover:text-[var(--cg-ink)]"
                        >
                          <span>{slot.label || 'Intervalo'}</span>
                          {isSlotLiveNow && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--cg-accent)]" />
                              Agora
                            </span>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={slot.id}
                    className={isSlotLiveNow ? 'bg-[var(--cg-accent)]/[0.03]' : ''}
                  >
                    <td
                      onContextMenu={(e) =>
                        openMenu(
                          e,
                          [
                            {
                              id: 'sl_ed',
                              label: 'Editar horário',
                              onSelect: () => openSlotEditor(slot),
                            },
                            {
                              id: 'sl_up',
                              label: 'Mover para cima',
                              icon: <ArrowUp className="w-3.5 h-3.5" />,
                              disabled: sIdx === 0,
                              onSelect: () => moveSlot(slot.id, -1),
                            },
                            {
                              id: 'sl_dn',
                              label: 'Mover para baixo',
                              icon: <ArrowDown className="w-3.5 h-3.5" />,
                              disabled: sIdx === data.timeSlots.length - 1,
                              onSelect: () => moveSlot(slot.id, 1),
                            },
                            { type: 'divider', id: 'sl_d' },
                            {
                              id: 'sl_rm',
                              label: 'Remover horário',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              danger: true,
                              onSelect: () => deleteSlot(slot.id),
                            },
                          ],
                          `${slot.start} – ${slot.end}`
                        )
                      }
                      className="px-3 py-3 align-top"
                    >
                      <button
                        type="button"
                        onClick={() => openSlotEditor(slot)}
                        title="Editar horário"
                        className="text-left group"
                      >
                        <div
                          className={`font-mono text-xs font-medium tabular-nums group-hover:text-[var(--cg-accent-text)] flex items-center gap-1.5 ${
                            isSlotLiveNow ? 'text-[var(--cg-accent-text)]' : 'text-[var(--cg-ink)]'
                          }`}
                        >
                          <span>{slot.start}</span>
                          {isSlotLiveNow && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--cg-accent)] animate-pulse" />
                          )}
                        </div>
                        <div className="font-mono text-[10.5px] tabular-nums text-[var(--cg-ink-muted)]">
                          {slot.end}
                        </div>
                      </button>
                    </td>

                    {TIMETABLE_WEEKDAYS.map((wd) => {
                      const entry = entryLookup.get(`${wd.id}__${slot.id}`);
                      const prof = entry?.professorId
                        ? profMap.get(entry.professorId)
                        : undefined;
                      const isToday = wd.jsDay === todayJsDay;
                      const isCurrentClass = Boolean(
                        entry && liveSchedule.currentClass?.entry.id === entry.id
                      );
                      const isNextClass = Boolean(
                        entry && !isCurrentClass && liveSchedule.nextClass?.entry.id === entry.id
                      );

                      return (
                        <td
                          key={wd.id}
                          className={`p-1.5 align-top border-l border-white/[0.05] h-[76px] ${
                            isToday ? 'bg-[var(--cg-accent)]/[0.03]' : ''
                          }`}
                        >
                          {entry ? (
                            <button
                              type="button"
                              onClick={() => openCellEditor(wd.id, slot.id)}
                              onContextMenu={(e) =>
                                openMenu(
                                  e,
                                  [
                                    {
                                      id: 'tt_ed',
                                      label: 'Editar aula',
                                      onSelect: () => openCellEditor(wd.id, slot.id),
                                    },
                                    ...(prof
                                      ? [
                                          {
                                            id: 'tt_prof',
                                            label: `Ficha de ${prof.name}`,
                                            icon: <User className="w-3.5 h-3.5" />,
                                            onSelect: () => onOpenProfessor(prof.id),
                                          },
                                        ]
                                      : []),
                                    {
                                      id: 'tt_doc',
                                      label: 'Novo estudo desta matéria',
                                      icon: <BookOpen className="w-3.5 h-3.5" />,
                                      onSelect: () =>
                                        onCreateStudyDocForSubject(entry.subject, entry.professorId),
                                    },
                                    { type: 'divider', id: 'tt_d1' },
                                    ...TIMETABLE_WEEKDAYS.filter((o) => o.id !== wd.id).map(
                                      (o) => ({
                                        id: `tt_cp_${o.id}`,
                                        label: `Copiar p/ ${o.full}`,
                                        icon: <Copy className="w-3.5 h-3.5" />,
                                        onSelect: () => copyEntryToDay(entry, o.id),
                                      })
                                    ),
                                    { type: 'divider', id: 'tt_d2' },
                                    {
                                      id: 'tt_rm',
                                      label: 'Limpar horário',
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      danger: true,
                                      onSelect: () => clearCell(wd.id, slot.id),
                                    },
                                  ],
                                  `${entry.subject} · ${wd.short}`
                                )
                              }
                              style={{
                                backgroundColor: hexAlpha(
                                  entry.color,
                                  isCurrentClass ? 0.28 : isNextClass ? 0.22 : 0.16
                                ),
                                borderColor: isCurrentClass
                                  ? 'var(--cg-accent)'
                                  : isNextClass
                                  ? 'rgba(251, 191, 36, 0.6)'
                                  : hexAlpha(entry.color, 0.35),
                              }}
                              className={`relative w-full h-full min-h-[62px] p-2.5 rounded-xl border text-left flex flex-col justify-between hover:brightness-115 transition-all ${
                                isCurrentClass
                                  ? 'ring-2 ring-[var(--cg-accent)]/55 shadow-md'
                                  : isNextClass
                                  ? 'ring-1 ring-amber-400/40'
                                  : ''
                              }`}
                            >
                              {isCurrentClass && (
                                <span className="inline-flex items-center gap-1 self-start mb-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[var(--cg-accent)] text-white">
                                  <span className="relative flex h-1.5 w-1.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                                  </span>
                                  Agora
                                </span>
                              )}
                              {isNextClass && (
                                <span className="inline-flex items-center gap-1 self-start mb-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider bg-amber-500/20 text-amber-200 border border-amber-400/35">
                                  Próxima
                                </span>
                              )}
                              <div className="flex items-start gap-1.5 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-full mt-1 shrink-0"
                                  style={{ backgroundColor: entry.color }}
                                />
                                <span className="text-xs font-semibold text-[var(--cg-ink)] leading-tight line-clamp-2">
                                  {entry.subject}
                                </span>
                              </div>
                              {(prof || entry.room) && (
                                <div className="mt-1 text-[10.5px] text-[var(--cg-ink-muted)] truncate">
                                  {prof ? prof.name : ''}
                                  {prof && entry.room ? ' · ' : ''}
                                  {entry.room || ''}
                                </div>
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCellEditor(wd.id, slot.id)}
                              title={`Adicionar aula (${wd.full} ${slot.start})`}
                              aria-label={`Adicionar aula em ${wd.full} às ${slot.start}`}
                              className="group w-full h-full min-h-[62px] rounded-xl flex items-center justify-center text-transparent hover:text-[var(--cg-ink-muted)] hover:bg-white/[0.03] transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Quiet unboxed subject summary */}
        {subjectSummary.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs text-[var(--cg-ink-muted)]">
            {subjectSummary.map(([name, meta]) => (
              <span key={name} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.color }}
                />
                <span className="text-[var(--cg-ink)]">{name}</span>
                <span className="font-mono tabular-nums text-[11px]">
                  {meta.count}×
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Class Entry Modal */}
      {entryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/55 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEntryModal(null);
          }}
        >
          <form
            onSubmit={handleSaveEntry}
            role="dialog"
            aria-modal="true"
            aria-label="Aula"
            className="w-full max-w-sm bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-2xl shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--cg-ink)]">
                {TIMETABLE_WEEKDAYS.find((w) => w.id === entryModal.day)?.full}
              </h2>
              <button
                type="button"
                onClick={() => setEntryModal(null)}
                title="Fechar"
                aria-label="Fechar"
                className="p-1 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <input
                type="text"
                autoFocus
                value={eSubject}
                onChange={(e) => {
                  setESubject(e.target.value);
                  setEError('');
                }}
                placeholder="Matéria"
                aria-label="Matéria"
                className="w-full px-3 py-2 text-sm rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
              {eError && <p className="mt-1 text-xs text-[#FCA5A5]">{eError}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={eProfId}
                onChange={(e) => {
                  const id = e.target.value;
                  setEProfId(id);
                  const found = profMap.get(id);
                  if (found && !eSubject.trim() && found.subject) {
                    setESubject(found.subject);
                  }
                  if (found && !eRoom.trim() && found.room) {
                    setERoom(found.room);
                  }
                }}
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

              <input
                type="text"
                value={eRoom}
                onChange={(e) => setERoom(e.target.value)}
                placeholder="Sala"
                aria-label="Sala"
                className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)]"
              />
            </div>

            <div className="flex items-center gap-1.5 pt-0.5">
              {CALENDAR_EVENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setEColor(c.hex)}
                  title={c.label}
                  aria-label={c.label}
                  style={{ backgroundColor: c.hex }}
                  className={`w-5 h-5 rounded-full transition-transform ${
                    eColor === c.hex
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[var(--cg-surface)]'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <textarea
              rows={2}
              value={eNotes}
              onChange={(e) => setENotes(e.target.value)}
              placeholder="Notas"
              aria-label="Notas da aula"
              className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)] focus:outline-none focus:border-[var(--cg-accent)] resize-none"
            />

            <div className="flex items-center justify-between pt-2 border-t border-[var(--cg-border)]">
              {entryModal.existing ? (
                <button
                  type="button"
                  onClick={() => {
                    clearCell(entryModal.day, entryModal.slotId);
                    setEntryModal(null);
                  }}
                  title="Limpar horário"
                  aria-label="Limpar horário"
                  className="p-2 text-[#FCA5A5] hover:bg-[#EF4444]/15 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEntryModal(null)}
                  className="px-3 py-1.5 text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] rounded-xl"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Time Slot Editor Modal */}
      {slotModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/55 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSlotModal(null);
          }}
        >
          <form
            onSubmit={handleSaveSlot}
            role="dialog"
            aria-modal="true"
            aria-label="Horário"
            className="w-full max-w-xs bg-[var(--cg-surface)] border border-[var(--cg-border)] rounded-2xl shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--cg-ink)]">
                {sIsBreak ? 'Intervalo' : 'Horário'}
              </h2>
              <button
                type="button"
                onClick={() => setSlotModal(null)}
                title="Fechar"
                aria-label="Fechar"
                className="p-1 text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[var(--cg-ink-muted)] mb-1">Início</label>
                <input
                  type="time"
                  value={sStart}
                  onChange={(e) => setSStart(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--cg-ink-muted)] mb-1">Fim</label>
                <input
                  type="time"
                  value={sEnd}
                  onChange={(e) => setSEnd(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--cg-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={sIsBreak}
                onChange={(e) => setSIsBreak(e.target.checked)}
                className="rounded accent-[var(--cg-accent)]"
              />
              Intervalo / pausa
            </label>

            {sIsBreak && (
              <input
                type="text"
                value={sLabel}
                onChange={(e) => setSLabel(e.target.value)}
                placeholder="Rótulo"
                aria-label="Rótulo do intervalo"
                className="w-full px-3 py-1.5 text-xs rounded-xl bg-[var(--cg-surface-soft)] border border-[var(--cg-border)] text-[var(--cg-ink)]"
              />
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[var(--cg-border)]">
              {slotModal.existing ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteSlot(slotModal.existing!.id);
                    setSlotModal(null);
                  }}
                  title="Remover horário"
                  aria-label="Remover horário"
                  className="p-2 text-[#FCA5A5] hover:bg-[#EF4444]/15 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSlotModal(null)}
                  className="px-3 py-1.5 text-xs text-[var(--cg-ink-muted)] hover:text-[var(--cg-ink)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[var(--cg-accent)] hover:bg-[var(--cg-accent-hover)] rounded-xl"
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
