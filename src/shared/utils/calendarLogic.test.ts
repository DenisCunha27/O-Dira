import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  computeMonthWeekSpans,
  computeSlotDurationMinutes,
  countStudyDocWords,
  createDefaultCalendarData,
  getEventsForDate,
  getInitials,
  getMonthGrid,
  getWeekDays,
  getWorkloadLevel,
  getWorkspaceKind,
  serializeStudyDocToMarkdown,
  shiftIsoDate,
  shiftMonth,
  sumEvalWeights,
} from './calendarLogic';
import type { CalendarEvent, StudyDocument } from '../../core/types/vault';

test('getMonthGrid returns aligned 35 or 42 day grid with Sunday or Monday start', () => {
  // Dec 2026 starts on Tuesday (2) and has 31 days -> 2 + 31 = 33 <= 35 cells
  const sunGrid = getMonthGrid(2026, 11, 0, '2026-12-07');
  assert.equal(sunGrid.length, 35);
  assert.equal(sunGrid[0].weekday, 0);
  assert.equal(sunGrid[0].iso, '2026-11-29');
  assert.equal(sunGrid.find((c) => c.isToday)?.iso, '2026-12-07');

  const monGrid = getMonthGrid(2026, 11, 1, '2026-12-07');
  assert.equal(monGrid.length, 35);
  assert.equal(monGrid[0].weekday, 1);
  assert.equal(monGrid[0].iso, '2026-11-30');

  // Aug 2026 starts on Saturday (6) with 31 days -> 6 + 31 = 37 -> 42 cells
  const sixRowGrid = getMonthGrid(2026, 7, 0, '2026-08-01');
  assert.equal(sixRowGrid.length, 42);
});

test('getWeekDays returns 7 consecutive days anchored cleanly', () => {
  const week = getWeekDays('2026-12-09', 0, '2026-12-07');
  assert.equal(week.length, 7);
  assert.equal(week[0].iso, '2026-12-06');
  assert.equal(week[6].iso, '2026-12-12');
  assert.equal(shiftIsoDate('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, monthIndex: 0 });
});

test('getEventsForDate includes multi-day spans and sorts allDay first then by startTime', () => {
  const events: CalendarEvent[] = [
    { id: '1', title: 'Prova', date: '2026-12-08', allDay: false, startTime: '14:00', color: '#EF4444', category: 'prova' },
    { id: '2', title: 'Semana Cultural', date: '2026-12-07', endDate: '2026-12-10', allDay: true, color: '#3B82F6', category: 'evento' },
    { id: '3', title: 'Aula Lab', date: '2026-12-08', allDay: false, startTime: '08:00', color: '#10B981', category: 'aula' },
  ];
  const day = getEventsForDate(events, '2026-12-08');
  assert.deepEqual(day.map((e) => e.id), ['2', '3', '1']);
  assert.equal(getEventsForDate(events, '2026-12-11').length, 0);
});

test('computeMonthWeekSpans clips cross-week events and stacks overlapping lanes without collisions', () => {
  const week = getWeekDays('2026-12-07', 0); // Sun Dec 6 .. Sat Dec 12
  const events: CalendarEvent[] = [
    { id: 'spanA', title: 'Congresso', date: '2026-12-04', endDate: '2026-12-08', allDay: true, color: '#3B82F6', category: 'evento' },
    { id: 'spanB', title: 'Entrega', date: '2026-12-08', endDate: '2026-12-14', allDay: true, color: '#EF4444', category: 'entrega' },
    { id: 'single', title: 'Monitoria', date: '2026-12-10', allDay: false, startTime: '10:00', color: '#10B981', category: 'aula' },
  ];
  const spans = computeMonthWeekSpans(week, events);
  const a = spans.find((s) => s.event.id === 'spanA')!;
  const b = spans.find((s) => s.event.id === 'spanB')!;
  const c = spans.find((s) => s.event.id === 'single')!;

  assert.equal(a.startCol, 0);
  assert.equal(a.span, 3);
  assert.equal(a.continuesLeft, true);
  assert.equal(a.continuesRight, false);
  assert.equal(a.lane, 0);

  assert.equal(b.startCol, 2);
  assert.equal(b.span, 5);
  assert.equal(b.continuesLeft, false);
  assert.equal(b.continuesRight, true);
  assert.equal(b.lane, 1); // overlaps on col 2 (Dec 8)

  assert.equal(c.lane, 0); // fits back into lane 0 on col 4 (Dec 10)
});

test('professor helpers sum weights, classify workload, and compute initials', () => {
  assert.equal(
    sumEvalWeights([
      { id: '1', name: 'Prova', weight: 50 },
      { id: '2', name: 'Trabalho', weight: 30 },
      { id: '3', name: 'Seminário', weight: 20 },
    ]),
    100
  );
  assert.equal(getWorkloadLevel(10).label, 'Baixa');
  assert.equal(getWorkloadLevel(40).label, 'Moderada');
  assert.equal(getWorkloadLevel(70).label, 'Alta');
  assert.equal(getWorkloadLevel(95).label, 'Constante');
  assert.equal(getInitials('Helena Martins Costa'), 'HC');
  assert.equal(getInitials('Dante'), 'DA');
});

test('timetable slot duration, defaults, workspace kind fallback, and study doc markdown export', () => {
  const defaults = createDefaultCalendarData();
  assert.equal(defaults.events.length, 0);
  assert.equal(defaults.professors.length, 0);
  assert.ok(defaults.timeSlots.length >= 5);
  assert.equal(computeSlotDurationMinutes({ id: 's', start: '07:30', end: '08:20' }), 50);
  assert.equal(getWorkspaceKind(undefined), 'universo');

  const doc: StudyDocument = {
    id: 'doc1',
    title: 'Derivadas e Limites',
    subject: 'Cálculo I',
    date: '2026-12-07',
    summary: 'Resumo da aula',
    coverColor: '#1E3A5F',
    tags: ['exatas', 'p1'],
    status: 'revisar',
    blocks: [
      { id: 'b1', type: 'h2', content: 'Regra da cadeia', indent: 0 },
      { id: 'b2', type: 'task', content: 'Resolver lista 3', indent: 0, checked: true },
    ],
    createdAt: '2026-12-07T00:00:00Z',
    updatedAt: '2026-12-07T00:00:00Z',
  };
  assert.equal(countStudyDocWords(doc), 9);
  const md = serializeStudyDocToMarkdown(doc, 'Prof. Carlos');
  assert.match(md, /materia: "Cálculo I"/);
  assert.match(md, /professor: "Prof\. Carlos"/);
  assert.match(md, /## Regra da cadeia/);
  assert.match(md, /- \[x\] Resolver lista 3/);
});
