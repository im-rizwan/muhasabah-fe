import type { Intention, IntentionHold, Task, TaskReference } from '@/api/intentions';
import { differenceInCalendarDays } from 'date-fns';
import { fromDay } from '@/features/shared/dates';
import {
  cleanText,
  groupTasks,
  heldTimes,
  hijriMonthOf,
  holdCovers,
  holdSpanLabel,
  holdingLabel,
  intentionSubtitle,
  linkedLine,
  newestTaskDay,
  oldestTaskDay,
  orderTasks,
  priorityId,
  priorityOf,
  rangeCaption,
  rangeOf,
  sameText,
  spanOf,
  statusId,
  statusOf,
  taskDayHeading,
  taskSubtitle,
  usesOf,
  weekOf,
} from '../intentions/logic';

// Friday 18 December 2026, 10:00 local
const now = new Date(2026, 11, 18, 10);
const at = (day: string) => `${day}T00:00:00.000Z`;

const statuses: TaskReference[] = [
  { id: 's1', name: 'NOT_STARTED' },
  { id: 's2', name: 'IN_PROGRESS' },
  { id: 's3', name: 'COMPLETED' },
] as TaskReference[];
const priorities: TaskReference[] = [
  { id: 'p1', name: 'LOW' },
  { id: 'p2', name: 'MEDIUM' },
  { id: 'p3', name: 'HIGH' },
] as TaskReference[];

const task = (id: string, day: string, s: string | null, p: string | null, intentionId: string | null = null): Task => ({
  id,
  title: id,
  date: at(day),
  intentionId,
  taskStatusId: s,
  taskPriorityId: p,
  notes: null,
});

describe('status and importance', () => {
  it('maps the API names both ways, with To do and Normal for none', () => {
    expect(statusId(statuses, 'done')).toBe('s3');
    expect(priorityId(priorities, 'normal')).toBe('p2');
    expect(statusId(undefined, 'todo')).toBeNull();
    expect(statusOf(task('a', '2026-12-18', 's2', null), statuses)).toBe('doing');
    expect(statusOf(task('a', '2026-12-18', null, null), statuses)).toBe('todo');
    expect(priorityOf(task('a', '2026-12-18', null, null), priorities)).toBe('normal');
    expect(priorityOf({ taskPriorityId: 'x', taskPriority: { id: 'x', name: 'HIGH' } as TaskReference }, undefined)).toBe('high');
  });

  it('puts done ones last, then the most important first', () => {
    const list = [task('done', '2026-12-18', 's3', 'p3'), task('low', '2026-12-18', 's1', 'p1'), task('high', '2026-12-18', 's2', 'p3'), task('normal', '2026-12-18', null, null)];
    expect(orderTasks(list, statuses, priorities).map((t) => t.id)).toEqual(['high', 'normal', 'low', 'done']);
  });

  it('names a task’s intention, and its importance only when it isn’t Normal', () => {
    const intentions: Intention[] = [{ id: 'i1', name: 'Be gentle at home' }];
    expect(taskSubtitle(task('a', '2026-12-18', null, 'p3', 'i1'), intentions, priorities)).toBe('Be gentle at home · High');
    expect(taskSubtitle(task('a', '2026-12-18', null, 'p2', 'i1'), intentions, priorities)).toBe('Be gentle at home');
    expect(taskSubtitle(task('a', '2026-12-18', null, 'p2'), intentions, priorities)).toBeUndefined();
  });
});

describe('days', () => {
  it('heads days as the design does', () => {
    expect(taskDayHeading('2026-12-19', now)).toBe('Tomorrow, Saturday 19 December');
    expect(taskDayHeading('2026-12-17', now)).toBe('Yesterday, Thursday 17 December');
    expect(taskDayHeading('2026-12-23', now)).toBe('Wednesday 23 December');
  });

  it('groups tasks by day, soonest or newest first', () => {
    const list = [task('b', '2026-12-21', null, null), task('a', '2026-12-19', null, null), task('c', '2026-12-21', null, null)];
    expect(groupTasks(list, 'soonest', now).map((g) => [g.day, g.tasks.map((t) => t.id)])).toEqual([
      ['2026-12-19', ['a']],
      ['2026-12-21', ['b', 'c']],
    ]);
    expect(groupTasks(list, 'newest', now)[0]!.day).toBe('2026-12-21');
  });

  it('keeps a task within a year either way', () => {
    expect(newestTaskDay(now)).toBe('2027-12-17');
    expect(oldestTaskDay(now)).toBe('2025-12-19');
  });
});

describe('holding an intention', () => {
  it('works out the chips’ ranges', () => {
    expect(weekOf('2026-12-18')).toEqual({ startDate: '2026-12-14', endDate: '2026-12-20' });
    expect(rangeOf('today', { startDate: 'x', endDate: 'y' }, now)).toEqual({ startDate: '2026-12-18', endDate: '2026-12-18' });
    const picked = { startDate: '2026-12-20', endDate: '2026-12-29' };
    expect(rangeOf('dates', picked, now)).toBe(picked);
    expect(spanOf({ startDate: '2026-12-14', endDate: '2026-12-20' }, now)).toBe('week');
    expect(spanOf(picked, now)).toBe('dates');
  });

  it('finds the whole Hijri month of a day', () => {
    const m = hijriMonthOf('2026-12-18');
    expect(m.startDate <= '2026-12-18' && m.endDate >= '2026-12-18').toBe(true);
    const days = differenceInCalendarDays(fromDay(m.endDate), fromDay(m.startDate)) + 1;
    expect([29, 30]).toContain(days);
    expect(spanOf({ startDate: m.startDate, endDate: m.endDate }, now)).toBe('month');
  });

  it('writes the range under the chips', () => {
    expect(rangeCaption({ startDate: '2026-12-14', endDate: '2026-12-20' })).toBe('Monday 14 to Sunday 20 December');
    expect(rangeCaption({ startDate: '2026-12-28', endDate: '2027-01-03' })).toBe('Monday 28 December 2026 to Sunday 3 January 2027');
    expect(rangeCaption({ startDate: '2026-12-18', endDate: '2026-12-18' })).toBe('Friday 18 December');
    expect(rangeCaption({ startDate: '2026-12-14', endDate: null })).toBe('From Monday 14 December');
  });

  it('says how long a hold runs', () => {
    const hold = (s: string | null, e: string | null, d = '2026-12-14') => ({ startDate: s ? at(s) : null, endDate: e ? at(e) : null, date: at(d) });
    expect(holdSpanLabel(hold('2026-12-14', '2026-12-20'), now)).toBe('This week, 14 to 20 December');
    expect(holdSpanLabel(hold('2026-12-18', '2026-12-18'), now)).toBe('Today');
    expect(holdSpanLabel(hold('2026-12-16', '2026-12-23'), now)).toBe('Through Wednesday 23 December');
    expect(holdSpanLabel(hold('2026-12-10', null), now)).toBe('From Thursday 10 December');
    const m = hijriMonthOf('2026-12-18');
    expect(holdSpanLabel(hold(m.startDate, m.endDate), now)).toMatch(/^Through \S+/);
    expect(holdingLabel(hold('2026-12-14', '2026-12-20'), now)).toBe('Holding this week');
    expect(holdingLabel(hold('2026-12-18', '2026-12-18'), now)).toBe('Holding today');
    // No startDate: the hold covers the day it was made
    expect(holdCovers(hold(null, null, '2026-12-18'), '2026-12-18')).toBe(true);
    expect(holdCovers(hold(null, null, '2026-12-17'), '2026-12-18')).toBe(false);
  });
});

describe('an intention’s numbers', () => {
  const intentions: Intention[] = [
    { id: 'i1', name: 'Be gentle', usageCount: 8 },
    { id: 'i2', name: 'Seek knowledge', usageCount: 0 },
  ];
  const holds = [
    { id: 'h1', intentionId: 'i1', startDate: at('2026-12-14'), endDate: at('2026-12-20'), date: at('2026-12-14') },
    { id: 'h2', intentionId: 'i1', startDate: at('2026-11-01'), endDate: at('2026-11-07'), date: at('2026-11-01') },
    { id: 'h3', intentionId: 'i1', startDate: at('2026-10-01'), endDate: at('2026-10-07'), date: at('2026-10-01') },
  ] as IntentionHold[];

  it('counts holds and tasks (usageCount less the holds)', () => {
    const uses = usesOf(intentions, holds, now);
    expect(uses.get('i1')).toMatchObject({ held: 3, tasks: 5, now: { id: 'h1' } });
    expect(uses.get('i2')).toMatchObject({ held: 0, tasks: 0, now: null });
    expect(intentionSubtitle(uses.get('i1'), now)).toBe('Holding this week · 5 tasks');
    expect(intentionSubtitle(uses.get('i2'), now)).toBe('Not held yet');
    expect(linkedLine(uses.get('i1')!)).toBe('It’s linked to 5 tasks and was held 3 times.');
    expect(linkedLine({ held: 1, tasks: 0, now: null })).toBe('It was held once.');
    expect(linkedLine({ held: 0, tasks: 1, now: null })).toBe('It’s linked to 1 task.');
    expect(heldTimes(2)).toBe('Held 2 times');
  });

  it('never counts below zero', () => {
    expect(usesOf([{ id: 'i1', name: 'x', usageCount: 1 }], holds, now).get('i1')!.tasks).toBe(0);
  });

  it('compares words as the API does', () => {
    expect(cleanText('  Be   gentle ')).toBe('Be gentle');
    expect(sameText('be GENTLE', ' Be gentle')).toBe(true);
  });
});
