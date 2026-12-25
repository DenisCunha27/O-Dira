import type {
  CalendarEvent,
  CalendarWorkspaceData,
  EvalMethod,
  StudyDocument,
  TimetableSlot,
  TimetableWeekday,
} from '../../core/types/vault';

export const CALENDAR_EVENT_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#3B82F6', label: 'Azul' },
  { hex: '#EF4444', label: 'Coral' },
  { hex: '#10B981', label: 'Esmeralda' },
  { hex: '#F59E0B', label: 'Âmbar' },
  { hex: '#8B5CF6', label: 'Violeta' },
  { hex: '#EC4899', label: 'Rosa' },
  { hex: '#14B8A6', label: 'Turquesa' },
  { hex: '#64748B', label: 'Ardósia' },
];

export const STUDY_COVER_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#1E3A5F', label: 'Cobalto' },
  { hex: '#1B4332', label: 'Bosque' },
  { hex: '#4A2C2A', label: 'Terracota' },
  { hex: '#3B2854', label: 'Ameixa' },
  { hex: '#164E63', label: 'Oceano' },
  { hex: '#42361D', label: 'Âmbar' },
  { hex: '#3F1D38', label: 'Vinho' },
  { hex: '#262C36', label: 'Grafite' },
];

export const DEFAULT_TIMETABLE_SLOTS: TimetableSlot[] = [
  { id: 'slot_1', start: '07:30', end: '08:20' },
  { id: 'slot_2', start: '08:20', end: '09:10' },
  { id: 'slot_3', start: '09:10', end: '10:00' },
  { id: 'slot_break', start: '10:00', end: '10:20', label: 'Intervalo', isBreak: true },
  { id: 'slot_4', start: '10:20', end: '11:10' },
  { id: 'slot_5', start: '11:10', end: '12:00' },
];

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const MONTH_SHORT_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

export const WEEKDAY_LETTERS_SUN = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const WEEKDAY_LETTERS_MON = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
export const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAY_FULL_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export function createDefaultCalendarData(): CalendarWorkspaceData {
  return {
    events: [],
    todos: [],
    timeSlots: DEFAULT_TIMETABLE_SLOTS.map((s) => ({ ...s })),
    timetable: [],
    professors: [],
    studyDocs: [],
    blackboardPhotos: [],
    aiFlashcards: [],
    flashcardReviews: {},
    firstDayOfWeek: 0, // Domingo first — Samsung Calendar PT-BR standard
  };
}

export function normalizeCalendarData(raw?: Partial<CalendarWorkspaceData> | null): CalendarWorkspaceData {
  const base = createDefaultCalendarData();
  if (!raw || typeof raw !== 'object') return base;
  return {
    events: Array.isArray(raw.events) ? raw.events : [],
    todos: Array.isArray(raw.todos) ? raw.todos : [],
    timeSlots: Array.isArray(raw.timeSlots) ? raw.timeSlots : base.timeSlots,
    timetable: Array.isArray(raw.timetable) ? raw.timetable : [],
    professors: Array.isArray(raw.professors) ? raw.professors : [],
    studyDocs: Array.isArray(raw.studyDocs) ? raw.studyDocs : [],
    blackboardPhotos: Array.isArray(raw.blackboardPhotos) ? raw.blackboardPhotos : [],
    aiFlashcards: Array.isArray(raw.aiFlashcards) ? raw.aiFlashcards : [],
    flashcardReviews:
      raw.flashcardReviews && typeof raw.flashcardReviews === 'object'
        ? { ...raw.flashcardReviews }
        : {},
    firstDayOfWeek: raw.firstDayOfWeek === 1 ? 1 : 0,
  };
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseIsoDate(iso?: string | null): { year: number; monthIndex: number; day: number; weekday: number } {
  const clean = typeof iso === 'string' ? iso.trim() : '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  const d = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    : new Date();
  return {
    year: d.getFullYear(),
    monthIndex: d.getMonth(),
    day: d.getDate(),
    weekday: d.getDay(),
  };
}

export function shiftIsoDate(iso: string, deltaDays: number): string {
  const { year, monthIndex, day } = parseIsoDate(iso);
  return toIsoDate(year, monthIndex, day + deltaDays);
}

export function shiftMonth(year: number, monthIndex: number, delta: number): { year: number; monthIndex: number } {
  const d = new Date(year, monthIndex + delta, 1);
  return { year: d.getFullYear(), monthIndex: d.getMonth() };
}

export interface MonthGridCell {
  iso: string;
  year: number;
  monthIndex: number;
  day: number;
  weekday: number; // 0=Sun..6=Sat
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function getMonthGrid(
  year: number,
  monthIndex: number,
  firstDayOfWeek: 0 | 1 = 0,
  todayIso?: string
): MonthGridCell[] {
  const now = new Date();
  const today = todayIso || toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = (firstOfMonth.getDay() - firstDayOfWeek + 7) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, monthIndex, 1 - startOffset + i);
    const iso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    cells.push({
      iso,
      year: d.getFullYear(),
      monthIndex: d.getMonth(),
      day: d.getDate(),
      weekday: d.getDay(),
      inCurrentMonth: d.getMonth() === monthIndex && d.getFullYear() === year,
      isToday: iso === today,
    });
  }
  return cells;
}

export function getWeekDays(
  anchorIso: string,
  firstDayOfWeek: 0 | 1 = 0,
  todayIso?: string
): MonthGridCell[] {
  const now = new Date();
  const today = todayIso || toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
  const { year, monthIndex, day, weekday } = parseIsoDate(anchorIso);
  const offset = (weekday - firstDayOfWeek + 7) % 7;
  const cells: MonthGridCell[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(year, monthIndex, day - offset + i);
    const iso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    cells.push({
      iso,
      year: d.getFullYear(),
      monthIndex: d.getMonth(),
      day: d.getDate(),
      weekday: d.getDay(),
      inCurrentMonth: d.getMonth() === monthIndex,
      isToday: iso === today,
    });
  }
  return cells;
}

export function getEffectiveEndDate(ev: CalendarEvent): string {
  if (ev.endDate && ev.endDate >= ev.date) return ev.endDate;
  return ev.date;
}

export function getEventsForDate(events: CalendarEvent[], iso: string): CalendarEvent[] {
  return events
    .filter((ev) => ev.date <= iso && getEffectiveEndDate(ev) >= iso)
    .sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      const aSpan = getEffectiveEndDate(a) > a.date ? 0 : 1;
      const bSpan = getEffectiveEndDate(b) > b.date ? 0 : 1;
      if (aSpan !== bSpan) return aSpan - bSpan;
      const tCmp = (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
      if (tCmp !== 0) return tCmp;
      return a.title.localeCompare(b.title, 'pt-BR');
    });
}

export interface WeekEventSpan {
  event: CalendarEvent;
  startCol: number; // 0..6
  span: number; // 1..7
  lane: number; // 0..N vertical stack row
  continuesLeft: boolean;
  continuesRight: boolean;
}

/**
 * Computes non-overlapping horizontal event bars for a 7-day calendar row,
 * just like Samsung One UI Calendar's multi-day spanning bars.
 */
export function computeMonthWeekSpans(
  weekCells: MonthGridCell[],
  events: CalendarEvent[]
): WeekEventSpan[] {
  if (weekCells.length !== 7) return [];
  const weekStart = weekCells[0].iso;
  const weekEnd = weekCells[6].iso;

  const overlapping = events
    .filter((ev) => ev.date <= weekEnd && getEffectiveEndDate(ev) >= weekStart)
    .map((ev) => {
      const end = getEffectiveEndDate(ev);
      const clippedStart = ev.date < weekStart ? weekStart : ev.date;
      const clippedEnd = end > weekEnd ? weekEnd : end;
      const rawStartCol = weekCells.findIndex((c) => c.iso === clippedStart);
      const rawEndCol = weekCells.findIndex((c) => c.iso === clippedEnd);
      const startCol = rawStartCol >= 0 ? Math.min(6, rawStartCol) : 0;
      const endCol = rawEndCol >= 0 ? Math.min(6, Math.max(startCol, rawEndCol)) : 6;
      return {
        event: ev,
        startCol,
        span: Math.max(1, Math.min(7 - startCol, endCol - startCol + 1)),
        continuesLeft: ev.date < weekStart,
        continuesRight: end > weekEnd,
      };
    })
    .sort((a, b) => {
      if (a.startCol !== b.startCol) return a.startCol - b.startCol;
      if (b.span !== a.span) return b.span - a.span;
      if (a.event.allDay !== b.event.allDay) return a.event.allDay ? -1 : 1;
      return (a.event.startTime || '99:99').localeCompare(b.event.startTime || '99:99');
    });

  const lanes: Array<boolean[]> = [];
  const placed: WeekEventSpan[] = [];

  for (const seg of overlapping) {
    let assignedLane = -1;
    for (let l = 0; l < lanes.length; l++) {
      let free = true;
      for (let c = seg.startCol; c < seg.startCol + seg.span; c++) {
        if (lanes[l][c]) {
          free = false;
          break;
        }
      }
      if (free) {
        assignedLane = l;
        break;
      }
    }
    if (assignedLane === -1) {
      assignedLane = lanes.length;
      lanes.push(new Array(7).fill(false));
    }
    for (let c = seg.startCol; c < seg.startCol + seg.span; c++) {
      lanes[assignedLane][c] = true;
    }
    placed.push({ ...seg, lane: assignedLane });
  }

  return placed;
}

export function jsDayToTimetableWeekday(jsDay: number): TimetableWeekday | null {
  switch (jsDay) {
    case 1:
      return 'seg';
    case 2:
      return 'ter';
    case 3:
      return 'qua';
    case 4:
      return 'qui';
    case 5:
      return 'sex';
    default:
      return null;
  }
}

export function sumEvalWeights(methods: EvalMethod[]): number {
  const total = methods.reduce((acc, m) => acc + (Number.isFinite(m.weight) ? Math.max(0, m.weight) : 0), 0);
  return Math.round(total * 10) / 10;
}

export function getWorkloadLevel(chance: number): { label: string; color: string } {
  const c = Math.max(0, Math.min(100, chance));
  if (c < 25) return { label: 'Baixa', color: '#10B981' };
  if (c < 55) return { label: 'Moderada', color: '#3B82F6' };
  if (c < 80) return { label: 'Alta', color: '#F59E0B' };
  return { label: 'Constante', color: '#EF4444' };
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatTimeMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

export function shiftTimePreserveDuration(
  origStart: string | undefined,
  origEnd: string | undefined,
  newStart: string
): { startTime: string; endTime?: string } {
  if (!origEnd) return { startTime: newStart };
  const oldStartMin = origStart ? formatTimeMinutes(origStart) : 0;
  const oldEndMin = formatTimeMinutes(origEnd);
  const durationMin = Math.max(15, oldEndMin > oldStartMin ? oldEndMin - oldStartMin : 60);
  const nextStartMin = formatTimeMinutes(newStart);
  return {
    startTime: newStart,
    endTime: minutesToTimeString(nextStartMin + durationMin),
  };
}

export function computeSlotDurationMinutes(slot: TimetableSlot): number {
  const diff = formatTimeMinutes(slot.end) - formatTimeMinutes(slot.start);
  return diff > 0 ? diff : 0;
}

export function formatDateShortPt(iso: string): string {
  const { day, monthIndex } = parseIsoDate(iso);
  return `${day} ${MONTH_SHORT_PT[monthIndex]}`;
}

export function formatDateHeaderPt(iso: string): string {
  const { day, monthIndex, weekday } = parseIsoDate(iso);
  return `${WEEKDAY_SHORT_PT[weekday]}, ${day} de ${MONTH_NAMES_PT[monthIndex].toLowerCase()}`;
}

export function countStudyDocWords(doc: StudyDocument): number {
  const chunks: string[] = [doc.summary || ''];
  for (const b of doc.blocks) {
    if (b.content) chunks.push(b.content);
    if (b.tableData) {
      for (const row of b.tableData) chunks.push(row.join(' '));
    }
  }
  const joined = chunks.join(' ').trim();
  if (!joined) return 0;
  return joined.split(/\s+/).filter(Boolean).length;
}

export function getStudyDocExcerpt(doc: StudyDocument, maxLen = 110): string {
  if (doc.summary.trim()) {
    return doc.summary.trim().slice(0, maxLen);
  }
  for (const b of doc.blocks) {
    const clean = b.content.trim();
    if (clean) return clean.slice(0, maxLen);
  }
  return '';
}

export function serializeStudyDocToMarkdown(doc: StudyDocument, professorName?: string): string {
  const lines: string[] = ['---'];
  lines.push(`titulo: "${doc.title.replace(/"/g, '\\"')}"`);
  if (doc.subject) lines.push(`materia: "${doc.subject.replace(/"/g, '\\"')}"`);
  if (professorName) lines.push(`professor: "${professorName.replace(/"/g, '\\"')}"`);
  lines.push(`data: ${doc.date}`);
  lines.push(`status: ${doc.status}`);
  if (doc.tags.length > 0) lines.push(`tags: [${doc.tags.map((t) => `"${t}"`).join(', ')}]`);
  lines.push('---', '');
  lines.push(`# ${doc.title}`, '');
  if (doc.summary.trim()) {
    lines.push(`> ${doc.summary.trim()}`, '');
  }
  let numCounter = 1;
  for (const b of doc.blocks) {
    if (b.type !== 'numbered') numCounter = 1;
    const indent = '  '.repeat(Math.max(0, b.indent || 0));
    switch (b.type) {
      case 'h1':
        lines.push(`# ${b.content}`, '');
        break;
      case 'h2':
        lines.push(`## ${b.content}`, '');
        break;
      case 'h3':
        lines.push(`### ${b.content}`, '');
        break;
      case 'bullet':
        lines.push(`${indent}- ${b.content}`);
        break;
      case 'numbered':
        lines.push(`${indent}${numCounter++}. ${b.content}`);
        break;
      case 'task':
        lines.push(`${indent}- [${b.checked ? 'x' : ' '}] ${b.content}`);
        break;
      case 'quote':
        lines.push(`> ${b.content}`, '');
        break;
      case 'callout':
        lines.push(`> **Nota:** ${b.content}`, '');
        break;
      case 'code':
        lines.push(`\`\`\`${b.language || ''}`, b.content, '```', '');
        break;
      case 'divider':
        lines.push('---', '');
        break;
      case 'table':
        if (b.tableData && b.tableData.length > 0) {
          const [head, ...rows] = b.tableData;
          lines.push(`| ${head.join(' | ')} |`);
          lines.push(`| ${head.map(() => '---').join(' | ')} |`);
          for (const r of rows) lines.push(`| ${r.join(' | ')} |`);
          lines.push('');
        }
        break;
      default:
        lines.push(b.content, '');
        break;
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}
