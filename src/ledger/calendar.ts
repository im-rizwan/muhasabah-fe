import { addDays, weekday } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { plainText } from './merge';
import type { CalendarRecord, ExcusedRow, HabitPlan, PlanSize, RoutineSpan, SwitchRow, VersionItem, VersionRecord } from './record';

/**
 * What a habit asks for on each day, once the versions of the routine and the
 * excused days are worked in. Everything that counts (Today, Rhythm, goals,
 * the reminders) reads these spans and needs to know nothing else, so no two
 * of them can disagree about a day.
 *
 * - One version at most is on at a time, from a day to a day. It says only what
 *   is different: another size, or left out. The five prayers are in all of them.
 * - A past day keeps the version as it was then (`held`), whatever is changed later.
 * - On an excused day everything can still be done and logged, and nothing is asked.
 */
export interface Calendar {
  versions: readonly VersionRecord[];
  switches: readonly SwitchRow[];
  excused: readonly ExcusedRow[];
}

const live = <T extends { dropped?: number }>(rows: readonly T[] | undefined): T[] => (rows ?? []).filter((r) => r.dropped === undefined);
export const calendarOf = (record: CalendarRecord | undefined, versions: readonly VersionRecord[]): Calendar => ({
  versions,
  switches: live(record?.switches).filter((s) => s.start <= s.end).sort((a, b) => (a.start < b.start ? -1 : 1)),
  excused: live(record?.excused).sort((a, b) => (a.start < b.start ? -1 : 1)),
});

/** What a version says of a habit while it's on; undefined: nothing, so it is as usual. */
function saidOf(calendar: Calendar, on: SwitchRow, habit: string): VersionItem | undefined {
  return live(on.held ?? calendar.versions.find((v) => v.id === on.version)?.items).find((i) => i.id === habit);
}

const covers = (s: { startDate: Day; endDate: Day | null }, day: Day) => s.startDate <= day && (s.endDate === null || s.endDate >= day);

/** The spans of a habit as they really are, day by day. */
export function spansOf(habit: HabitPlan, calendar: Calendar): readonly RoutineSpan[] {
  if (!calendar.switches.length && !calendar.excused.length) return habit.spans;
  const cuts = new Set<Day>();
  for (const s of habit.spans) {
    cuts.add(s.startDate);
    if (s.endDate !== null) cuts.add(addDays(s.endDate, 1));
  }
  for (const s of [...calendar.switches, ...calendar.excused]) {
    cuts.add(s.start);
    if (s.end !== null) cuts.add(addDays(s.end, 1));
  }
  const days = [...cuts].sort();
  const spans: RoutineSpan[] = [];
  days.forEach((day, i) => {
    const plan = planOn(habit, calendar, day);
    if (!plan) return;
    const endDate = i + 1 < days.length ? addDays(days[i + 1]!, -1) : null;
    const last = spans[spans.length - 1];
    if (last && last.endDate === addDays(day, -1) && plainText({ ...last, startDate: day, endDate }) === plainText({ ...plan, startDate: day, endDate })) last.endDate = endDate;
    else spans.push({ ...plan, startDate: day, endDate });
  });
  return spans;
}

function planOn(habit: HabitPlan, calendar: Calendar, day: Day): Omit<RoutineSpan, 'startDate' | 'endDate'> | null {
  const { startDate: _start, endDate: _end, ...usual } = habit.spans.find((s) => covers(s, day)) ?? { startDate: null };
  let plan: PlanSize | null = _start === null ? null : (usual as PlanSize);
  let versionId: string | undefined;
  const on = habit.kind === 'PRAYERS' ? undefined : calendar.switches.find((s) => s.start <= day && s.end >= day);
  const said = on && saidOf(calendar, on, habit.id);
  if (said && (plan || said.only)) {
    plan = said.plan;
    versionId = on.version;
  }
  if (!plan) return null;
  const excused = calendar.excused.some((e) => e.start <= day && (e.end === null || e.end >= day));
  return { ...plan, ...(versionId ? { versionId } : null), ...(excused ? { days: [], excused: true as const } : null) };
}

/** Why a habit that has a size asks for nothing on a day: it's excused, or its version leaves it out. */
export function restsOn(habit: HabitPlan, calendar: Calendar, day: Day): boolean {
  if (calendar.excused.some((e) => e.start <= day && (e.end === null || e.end >= day))) return true;
  return habit.spans.some((s) => covers(s, day)) && !planOn(habit, calendar, day);
}

// ── So many times a week ─────────────────────────────────────────────────────

/** The Monday of a day's week. */
export const mondayOf = (day: Day): Day => addDays(day, -((weekday(day) + 6) % 7));

/**
 * On how many days it is asked of a week that has only so many days for it:
 * one that began on a Thursday, or with excused days. Shorter, and never harder.
 */
export const shareOf = (perWeek: number, days: number): number => Math.min(days, Math.round((perWeek * days) / 7));

export interface Week {
  /** On how many days of this week it was done before the day. */
  before: number;
  /** On how many it is asked. */
  of: number;
  /** Days left for it after the day. */
  after: number;
}

/** Where a habit that is asked so many times a week stands on a day of it. */
export function weekOf(spans: readonly RoutineSpan[], day: Day, keptOn: (day: Day) => boolean): Week | null {
  const perWeek = spans.find((s) => covers(s, day))?.perWeek;
  if (!perWeek) return null;
  const monday = mondayOf(day);
  const week = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).filter((d) => spans.some((s) => covers(s, d) && s.perWeek === perWeek && !s.excused));
  return { before: week.filter((d) => d < day && keptOn(d)).length, of: shareOf(perWeek, week.length), after: week.filter((d) => d > day).length };
}

/** Whether a day of such a week counts as asked: it was done and still needed, or it went by and what is left of the week is too short. */
export const askedOf = ({ before, of, after }: Week, kept: boolean): boolean => (kept ? before < of : after < of - before);

// ── Turning versions on and off ──────────────────────────────────────────────

/** How a split or shortened row is written down: when, and the id of a second piece. */
export interface Stamp {
  now: (row: SwitchRow) => number;
  newId: (row: SwitchRow) => string;
}

/** The switches with room made for a new one: what it covers of others goes, and what is outside stays. */
export function withSwitch(rows: readonly SwitchRow[], add: SwitchRow, { now, newId }: Stamp): SwitchRow[] {
  const out: SwitchRow[] = [];
  for (const row of rows) {
    if (row.id === add.id) continue;
    if (row.dropped !== undefined || row.end < add.start || row.start > add.end) {
      out.push(row);
      continue;
    }
    const changed = now(row);
    const before = row.start < add.start ? { ...row, end: addDays(add.start, -1), changed } : null;
    const after = row.end > add.end ? { ...row, start: addDays(add.end, 1), changed, ...(before ? { id: newId(row), at: changed } : null) } : null;
    if (before) out.push(before);
    if (after) out.push(after);
    if (!before && !after) out.push({ ...row, dropped: changed, changed });
  }
  return [...out, add];
}

/** Two devices each turned a version on over the same days: the one that was set later stands, the same way everywhere. */
export function withoutOverlaps(rows: readonly SwitchRow[]): readonly SwitchRow[] {
  const on = live(rows);
  if (!on.some((a) => on.some((b) => a !== b && a.start <= b.end && a.end >= b.start))) return rows;
  const byAge = [...rows].sort((a, b) => a.changed - b.changed || (a.id < b.id ? -1 : 1));
  const later: Stamp = { now: (row) => row.changed + 1, newId: (row) => `${row.id}x` };
  return byAge.reduce<SwitchRow[]>((done, row) => (row.dropped === undefined ? withSwitch(done, row, later) : [...done, row]), []);
}

/**
 * Before a version is changed from a day on: what it said until then is written
 * beside the days it was on, so those stay as they were.
 */
export function heldUntil(rows: readonly SwitchRow[], version: VersionRecord, from: Day, { now, newId }: Stamp): SwitchRow[] {
  return rows.flatMap((row) => {
    if (row.version !== version.id || row.dropped !== undefined || row.held || row.start >= from) return [row];
    const held = live(version.items);
    const changed = now(row);
    if (row.end < from) return [{ ...row, held, changed }];
    return [{ ...row, end: addDays(from, -1), held, changed }, { ...row, id: newId(row), at: changed, start: from, changed }];
  });
}
