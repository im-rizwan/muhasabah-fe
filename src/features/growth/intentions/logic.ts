import { addDays, addYears, format, getISODay } from 'date-fns';
import type { Intention, IntentionHold, Task, TaskReference } from '@/api/intentions';
import { fromDay, longDay, shiftDay, today, toDay, type Day } from '@/features/shared/dates';
import { hijriFor, hijriMonthName } from '@/features/shared/hijri';

// ── Status and importance ──────────────────────────────────────────────────────

/** Where a task stands, as the segmented control has it. */
export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'low' | 'normal' | 'high';

/** API values (flows/11): NOT_STARTED = To do, IN_PROGRESS = Doing, COMPLETED = Done. */
const STATUS_NAMES: Record<TaskStatus, string> = { todo: 'NOT_STARTED', doing: 'IN_PROGRESS', done: 'COMPLETED' };
/** LOW = Low, MEDIUM = Normal, HIGH = High. */
const PRIORITY_NAMES: Record<TaskPriority, string> = { low: 'LOW', normal: 'MEDIUM', high: 'HIGH' };

export const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'Doing' },
  { value: 'done', label: 'Done' },
];

export const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

export const statusLabel = (s: TaskStatus) => STATUS_OPTIONS.find((o) => o.value === s)!.label;
export const priorityLabel = (p: TaskPriority) => PRIORITY_OPTIONS.find((o) => o.value === p)!.label;

/** The reference row's id for a status or importance, or null when the list isn't known yet. */
export function statusId(refs: TaskReference[] | undefined, s: TaskStatus): string | null {
  return refs?.find((r) => r.name === STATUS_NAMES[s])?.id ?? null;
}

export function priorityId(refs: TaskReference[] | undefined, p: TaskPriority): string | null {
  return refs?.find((r) => r.name === PRIORITY_NAMES[p])?.id ?? null;
}

/** A task with no status counts as To do (note 97). */
export function statusOf(task: Pick<Task, 'taskStatusId' | 'taskStatus'>, refs?: TaskReference[]): TaskStatus {
  const name = task.taskStatus?.name ?? refs?.find((r) => r.id === task.taskStatusId)?.name;
  const found = (Object.keys(STATUS_NAMES) as TaskStatus[]).find((k) => STATUS_NAMES[k] === name);
  return found ?? 'todo';
}

/** A task with no importance counts as Normal. */
export function priorityOf(task: Pick<Task, 'taskPriorityId' | 'taskPriority'>, refs?: TaskReference[]): TaskPriority {
  const name = task.taskPriority?.name ?? refs?.find((r) => r.id === task.taskPriorityId)?.name;
  const found = (Object.keys(PRIORITY_NAMES) as TaskPriority[]).find((k) => PRIORITY_NAMES[k] === name);
  return found ?? 'normal';
}

/** The reference row for an id, for the row shown before the server answers. */
export function refRow(refs: TaskReference[] | undefined, id: string | null): TaskReference | null {
  return id ? (refs?.find((r) => r.id === id) ?? null) : null;
}

// ── Task rows ─────────────────────────────────────────────────────────────────

/** "Be gentle at home · High": its intention, and its importance only when it isn't Normal (IN-Intentions). */
export function taskSubtitle(task: Task, intentions: Intention[] | undefined, refs?: TaskReference[]): string | undefined {
  const name = task.intentionId ? (intentions?.find((i) => i.id === task.intentionId)?.name ?? task.intention?.name) : undefined;
  const p = priorityOf(task, refs);
  const parts = [name, p === 'normal' ? undefined : priorityLabel(p)].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

/** Done ones last, then by importance, then as the API sent them (newest first). */
export function orderTasks(tasks: Task[], statusRefs?: TaskReference[], priorityRefs?: TaskReference[]): Task[] {
  const rank = { high: 0, normal: 1, low: 2 } as const;
  return tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => {
      const da = statusOf(a.t, statusRefs) === 'done' ? 1 : 0;
      const db = statusOf(b.t, statusRefs) === 'done' ? 1 : 0;
      if (da !== db) return da - db;
      const pa = rank[priorityOf(a.t, priorityRefs)];
      const pb = rank[priorityOf(b.t, priorityRefs)];
      return pa !== pb ? pa - pb : a.i - b.i;
    })
    .map(({ t }) => t);
}

/** "Tomorrow, Tuesday 15 December", "Yesterday, Sunday 13 December", "Today, Monday 14 December" or the day (IN-Tasks-days). */
export function taskDayHeading(day: Day, now: Date = new Date()): string {
  const t = today(now);
  if (day === t) return `Today, ${longDay(day)}`;
  if (day === shiftDay(t, 1)) return `Tomorrow, ${longDay(day)}`;
  if (day === shiftDay(t, -1)) return `Yesterday, ${longDay(day)}`;
  return longDay(day);
}

/** The Day field: "Today, Monday 14 December" (IN-Task-detail) or "Wednesday 16 December" (IN-Task-add). */
export function taskDayValue(day: Day, now: Date = new Date()): string {
  return day === today(now) ? `Today, ${longDay(day)}` : day === shiftDay(today(now), 1) ? `Tomorrow, ${longDay(day)}` : longDay(day);
}

export interface TaskGroup {
  day: Day;
  title: string;
  tasks: Task[];
}

/** Tasks by day: soonest first (Coming up) or newest first (Earlier). */
export function groupTasks(tasks: Task[], order: 'soonest' | 'newest', now: Date = new Date()): TaskGroup[] {
  const byDay = new Map<Day, Task[]>();
  for (const t of tasks) {
    const d = t.date.slice(0, 10);
    const list = byDay.get(d);
    if (list) list.push(t);
    else byDay.set(d, [t]);
  }
  const days = [...byDay.keys()].sort();
  if (order === 'newest') days.reverse();
  return days.map((day) => ({ day, title: taskDayHeading(day, now), tasks: byDay.get(day)! }));
}

// ── What Today shows ──────────────────────────────────────────────────────────

/** How many days a task left undone stays on Today; after that it waits under Tasks. */
export const CARRY_DAYS = 7;
/** How many days ahead Today looks. */
export const SOON_DAYS = 3;

/** Tasks left undone, the longest waiting first. */
export function stillToDo(tasks: Task[] | undefined, refs?: TaskReference[]): Task[] {
  return (tasks ?? []).filter((t) => statusOf(t, refs) !== 'done').sort((a, b) => a.date.localeCompare(b.date));
}

/** The next few days' tasks, soonest first. */
export function comingSoon(tasks: Task[] | undefined, now: Date = new Date()): Task[] {
  const first = today(now);
  const last = shiftDay(first, SOON_DAYS);
  // After midnight yesterday's list still holds what is today's by now: Today has those already
  return (tasks ?? []).filter((t) => t.date.slice(0, 10) > first && t.date.slice(0, 10) <= last).sort((a, b) => a.date.localeCompare(b.date));
}

/** "From yesterday", "From Monday", "Tomorrow", "Thursday", "Sunday 27 December": a task's day beside today. */
export function dayCaption(day: Day, now: Date = new Date()): string | undefined {
  const t = today(now);
  if (day === t) return undefined;
  if (day === shiftDay(t, 1)) return 'Tomorrow';
  if (day === shiftDay(t, -1)) return 'From yesterday';
  if (day > t) return day <= shiftDay(t, 6) ? format(fromDay(day), 'EEEE') : longDay(day);
  return day >= shiftDay(t, -6) ? `From ${format(fromDay(day), 'EEEE')}` : `From ${longDay(day)}`;
}

// ── Days a task can have ──────────────────────────────────────────────────────

/** The oldest day a task can have: the API keeps a year back (one day short, for every time zone). */
export function oldestTaskDay(now: Date = new Date()): Day {
  return toDay(addDays(addYears(midnight(now), -1), 1));
}

/** The furthest day a task can be planned for: a year ahead (one day short). */
export function newestTaskDay(now: Date = new Date()): Day {
  return toDay(addDays(addYears(midnight(now), 1), -1));
}

function midnight(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// ── Holding an intention ──────────────────────────────────────────────────────

/** For how long (IN-Hold): Today, This week, This month (the Hijri month), Pick dates. */
export type HoldSpan = 'today' | 'week' | 'month' | 'dates';

export const SPAN_OPTIONS: { value: HoldSpan; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'dates', label: 'Pick dates' },
];

export interface DayRange {
  startDate: Day;
  endDate: Day;
}

/** Monday to Sunday of the week that holds `day`. */
export function weekOf(day: Day): DayRange {
  const d = fromDay(day);
  const monday = addDays(d, -(getISODay(d) - 1));
  return { startDate: toDay(monday), endDate: toDay(addDays(monday, 6)) };
}

/** The Gregorian days of the Hijri month that holds `day`, first to last. */
export function hijriMonthOf(day: Day): DayRange & { month: number } {
  const h = hijriFor(day);
  const start = shiftDay(day, -(h.day - 1));
  let end = day;
  // A Hijri month has 29 or 30 days: walk to the last day that is still in it
  for (let i = 0; i < 31; i += 1) {
    const next = shiftDay(end, 1);
    const n = hijriFor(next);
    if (n.month !== h.month || n.year !== h.year) break;
    end = next;
  }
  return { startDate: start, endDate: end, month: h.month };
}

/** The range a chip stands for, from today. `dates` keeps the range picked. */
export function rangeOf(span: HoldSpan, picked: DayRange, now: Date = new Date()): DayRange {
  const t = today(now);
  switch (span) {
    case 'today':
      return { startDate: t, endDate: t };
    case 'week':
      return weekOf(t);
    case 'month': {
      const m = hijriMonthOf(t);
      return { startDate: m.startDate, endDate: m.endDate };
    }
    case 'dates':
      return picked;
  }
}

/** Which chip a range is: the one it matches today, else Pick dates. */
export function spanOf(range: DayRange, now: Date = new Date()): HoldSpan {
  for (const s of ['today', 'week', 'month'] as const) {
    const r = rangeOf(s, range, now);
    if (r.startDate === range.startDate && r.endDate === range.endDate) return s;
  }
  return 'dates';
}

/**
 * "Monday 14 to Sunday 20 December", "Friday 11 December to Saturday 9 January",
 * "Monday 14 December" (IN-Hold's caption); "From Monday 14 December" for a
 * hold with no last day.
 */
export function rangeCaption({ startDate, endDate }: { startDate: Day; endDate: Day | null }): string {
  if (endDate === null) return `From ${longDay(startDate)}`;
  if (startDate === endDate) return longDay(startDate);
  const a = fromDay(startDate);
  const b = fromDay(endDate);
  if (a.getFullYear() !== b.getFullYear()) return `${format(a, 'EEEE d MMMM yyyy')} to ${format(b, 'EEEE d MMMM yyyy')}`;
  if (a.getMonth() !== b.getMonth()) return `${longDay(startDate)} to ${longDay(endDate)}`;
  return `${format(a, 'EEEE d')} to ${longDay(endDate)}`;
}

/** "14 to 20 December", "11 December to 9 January". */
function shortRange({ startDate, endDate }: DayRange): string {
  const a = fromDay(startDate);
  const b = fromDay(endDate);
  if (a.getFullYear() !== b.getFullYear()) return `${format(a, 'd MMMM yyyy')} to ${format(b, 'd MMMM yyyy')}`;
  if (a.getMonth() !== b.getMonth()) return `${format(a, 'd MMMM')} to ${format(b, 'd MMMM')}`;
  return `${format(a, 'd')} to ${format(b, 'd MMMM')}`;
}

/** A hold's days: from its startDate (or the day it was made) to its endDate (or open). */
export function holdRange(hold: Pick<IntentionHold, 'startDate' | 'endDate' | 'date'>): { startDate: Day; endDate: Day | null } {
  const start = (hold.startDate ?? hold.date).slice(0, 10);
  if (hold.endDate) return { startDate: start, endDate: hold.endDate.slice(0, 10) };
  return { startDate: start, endDate: hold.startDate ? null : start };
}

/** Whether a hold covers `day`. */
export function holdCovers(hold: Pick<IntentionHold, 'startDate' | 'endDate' | 'date'>, day: Day): boolean {
  const r = holdRange(hold);
  return r.startDate <= day && (r.endDate === null || r.endDate >= day);
}

/**
 * How long a hold runs, in the words of IN-Intentions: "Today", "This week,
 * 14 to 20 December", "Through Rajab", "Through Wednesday 23 December",
 * "From Monday 14 December" (no end), or "14 to 23 December".
 */
export function holdSpanLabel(hold: Pick<IntentionHold, 'startDate' | 'endDate' | 'date'>, now: Date = new Date()): string {
  const t = today(now);
  const r = holdRange(hold);
  if (r.endDate === null) return `From ${longDay(r.startDate)}`;
  const range = { startDate: r.startDate, endDate: r.endDate };
  if (r.startDate === r.endDate) return r.startDate === t ? 'Today' : longDay(r.startDate);
  const week = weekOf(t);
  if (range.startDate === week.startDate && range.endDate === week.endDate) return `This week, ${shortRange(range)}`;
  const month = hijriMonthOf(r.startDate);
  if (month.startDate === r.startDate && month.endDate === r.endDate) return `Through ${hijriMonthName(month.month)}`;
  if (r.startDate <= t && r.endDate >= t) return `Through ${longDay(r.endDate)}`;
  return shortRange(range);
}

/** "Holding through Rajab", "Holding this week", "Holding today" (IN-Hold's radio rows, IN-All-intentions). */
export function holdingLabel(hold: Pick<IntentionHold, 'startDate' | 'endDate' | 'date'>, now: Date = new Date()): string {
  const span = holdSpanLabel(hold, now);
  if (span === 'Today') return 'Holding today';
  if (span.startsWith('This week')) return 'Holding this week';
  if (span.startsWith('Through ')) return `Holding ${span[0]!.toLowerCase()}${span.slice(1)}`;
  if (span.startsWith('From ')) return `Holding since ${span.slice('From '.length)}`;
  return `Holding ${span}`;
}

/** "Held once", "Held 3 times", "Not held yet". */
export function heldTimes(n: number): string {
  if (n <= 0) return 'Not held yet';
  return n === 1 ? 'Held once' : `Held ${n} times`;
}

/** "1 task", "5 tasks". */
export function tasksCount(n: number): string {
  return n === 1 ? '1 task' : `${n} tasks`;
}

// ── An intention's numbers ────────────────────────────────────────────────────

export interface IntentionUse {
  /** Holds of it, ever. */
  held: number;
  /** Tasks linked to it: its usageCount less its holds. */
  tasks: number;
  /** The hold covering today, if it is held now. */
  now: IntentionHold | null;
}

/**
 * How each intention is used. The API's usageCount counts tasks and holds
 * together (note 99), so the tasks are what's left once the holds (read in
 * full) are taken off. Rows not yet counted by the server (made on this
 * device) can make the subtraction short, so it never goes below zero.
 */
export function usesOf(intentions: Intention[] | undefined, holds: IntentionHold[] | undefined, now: Date = new Date()): Map<string, IntentionUse> {
  const t = today(now);
  const out = new Map<string, IntentionUse>();
  for (const i of intentions ?? []) out.set(i.id, { held: 0, tasks: 0, now: null });
  for (const h of holds ?? []) {
    const u = out.get(h.intentionId);
    if (!u) continue;
    u.held += 1;
    if (!u.now && holdCovers(h, t)) u.now = h;
  }
  for (const i of intentions ?? []) {
    const u = out.get(i.id)!;
    u.tasks = Math.max(0, (i.usageCount ?? 0) - u.held);
  }
  return out;
}

/** IN-All-intentions: "Held 3 times · 5 tasks", "Holding through Rajab · 4 tasks", "Held once". */
export function intentionSubtitle(use: IntentionUse | undefined, now: Date = new Date()): string {
  if (!use) return heldTimes(0);
  const first = use.now ? holdingLabel(use.now, now) : heldTimes(use.held);
  return use.tasks ? `${first} · ${tasksCount(use.tasks)}` : first;
}

/** IN-Hold's radio rows: "Holding through Rajab", else how often it was held. */
export function intentionDescription(use: IntentionUse | undefined, now: Date = new Date()): string {
  if (!use) return heldTimes(0);
  return use.now ? holdingLabel(use.now, now) : heldTimes(use.held);
}

/** IN-Intention-cant-remove: "It’s linked to 5 tasks and was held 3 times." */
export function linkedLine(use: IntentionUse): string {
  const held = heldTimes(use.held).toLowerCase();
  if (!use.tasks) return `It was ${held}.`;
  return use.held ? `It’s linked to ${tasksCount(use.tasks)} and was ${held}.` : `It’s linked to ${tasksCount(use.tasks)}.`;
}

// ── Names ─────────────────────────────────────────────────────────────────────

export const INTENTION_MIN = 2;
export const INTENTION_MAX = 200;
export const TASK_MAX = 200;

/** "  Be   gentle " → "Be gentle" (the API trims and folds spaces the same way). */
export function cleanText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export const sameText = (a: string, b: string) => cleanText(a).toLowerCase() === cleanText(b).toLowerCase();
