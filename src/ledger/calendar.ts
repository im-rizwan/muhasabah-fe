import { addDays, weekStart } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { leftOut } from './falls';
import { plainText } from './merge';
import type { CalendarRecord, ExcusedRow, HabitPlan, PlanSize, RoutineSpan, SwitchRow, VersionItem, VersionRecord } from './record';

/**
 * What a habit asks for on each day, once the versions of the routine and the
 * excused days are worked in. Everything that counts (Today, Rhythm, goals,
 * the reminders) reads these spans and needs to know nothing else, so no two
 * of them can disagree about a day.
 *
 * - One version at most is on at a time, from a day to a day: of two, the one turned on later. When that ends,
 *   or is taken off, the other is there again. A version says only what is different: another size, or left out.
 *   The five prayers are in all of them.
 * - A past day keeps what the version said then (`before`), whatever is changed later, also once it's removed.
 * - On an excused day everything can still be done and logged, and nothing is asked.
 */
export interface Calendar {
  /** Removed ones too: the days they were on stay as they were. */
  versions: readonly VersionRecord[];
  /** The one turned on last is first. */
  switches: readonly SwitchRow[];
  excused: readonly ExcusedRow[];
}

const live = <T extends { dropped?: number }>(rows: readonly T[] | undefined): T[] => (rows ?? []).filter((r) => r.dropped === undefined);
export const calendarOf = (record: CalendarRecord | undefined, versions: readonly VersionRecord[]): Calendar => ({
  versions,
  switches: live(record?.switches)
    // Turned on here while another device removed it: it ended on the day it was removed
    .map((s) => cutAt(s, versions.find((v) => v.id === s.version)))
    .filter((s) => s.start <= s.end)
    .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1)),
  excused: live(record?.excused).sort((a, b) => (a.start < b.start ? -1 : 1)),
});

const cutAt = (s: SwitchRow, version: VersionRecord | undefined): SwitchRow => {
  if (version?.dropped === undefined || version.became) return s;
  const removed = version.removed ?? dayOf(version.dropped);
  return s.end >= removed ? { ...s, end: addDays(removed, -1) } : s;
};
/** The day of a moment, in UTC: for what doesn't say its day. */
export const dayOf = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

/** The version that is on. */
export const versionOf = (calendar: Calendar, day: Day): VersionRecord | undefined => {
  const on = calendar.switches.find((s) => s.start <= day && s.end >= day);
  return on && calendar.versions.find((v) => v.id === on.version);
};

/** What a version said of a habit on a day: a size, null for left out, undefined for as usual. */
export function saidOn(item: VersionItem | undefined, day: Day): PlanSize | null | undefined {
  const then = item?.before?.find((b) => b.until >= day);
  if (then) return then.plan;
  return item && item.dropped === undefined ? item.plan : undefined;
}

const covers = (s: { startDate: Day; endDate: Day | null }, day: Day) => s.startDate <= day && (s.endDate === null || s.endDate >= day);
const isExcused = (calendar: Calendar, day: Day) => calendar.excused.some((e) => e.start <= day && (e.end === null || e.end >= day));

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
  for (const v of calendar.versions) for (const b of v.items.find((i) => i.id === habit.id)?.before ?? []) cuts.add(addDays(b.until, 1));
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
  const on = habit.kind === 'PRAYERS' ? undefined : versionOf(calendar, day);
  const item = on?.items.find((i) => i.id === habit.id);
  const said = saidOn(item, day);
  if (said !== undefined && (plan || item!.only)) {
    plan = said;
    versionId = on!.id;
  }
  if (!plan) return null;
  return { ...plan, ...(versionId ? { versionId } : null), ...(isExcused(calendar, day) ? { excused: true as const } : null), ...(habit.kind === 'FASTING' && on?.kind === 'RAMADAN' ? { ramadan: true as const } : null) };
}

/** Why a habit that has a size asks for nothing on a day: it's excused, or its version leaves it out. */
export function restsOn(habit: HabitPlan, calendar: Calendar, day: Day): boolean {
  if (isExcused(calendar, day)) return true;
  return habit.spans.some((s) => covers(s, day)) && !planOn(habit, calendar, day);
}

// ── So many times a week ─────────────────────────────────────────────────────

/**
 * On how many days it is asked of a week that has only so many days for it:
 * one that began on a Thursday, or with excused days. Shorter, and never harder.
 */
export const shareOf = (perWeek: number, days: number): number => Math.min(days, Math.round((perWeek * days) / 7));

export interface Week {
  /** On how many days of this week it was done before the day. */
  before: number;
  /** On how many it is asked, for the page. */
  of: number;
  /** On how many as far as the day itself could know: what lay ahead of it was still a whole week. */
  due: number;
  /** Days of the week after the day. */
  after: number;
}

/**
 * Where a habit that is asked so many times a week stands on a day of it. What
 * comes after the day (excused days from Friday on, Travel, a pause) never
 * changes whether the day itself was asked.
 */
export function weekOf({ kind, spans }: Pick<HabitPlan, 'kind' | 'spans'>, day: Day, keptOn: (day: Day) => boolean): Week | null {
  const on = (d: Day) => spans.find((s) => covers(s, d));
  const perWeek = on(day)?.perWeek;
  if (!perWeek) return null;
  // Eid is known beforehand: a fast has a shorter week from its first day on
  const week = weekAround(day).filter((d) => !leftOut(kind, d, on(d)?.ramadan));
  const asks = (d: Day) => spans.some((s) => covers(s, d) && !s.excused);
  return {
    before: doneBefore(spans, day, keptOn),
    of: shareOf(perWeek, week.filter(asks).length),
    due: shareOf(perWeek, week.filter((d) => d > day || asks(d)).length),
    after: week.filter((d) => d > day).length,
  };
}
const weekAround = (day: Day): Day[] => [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(weekStart(day), n));
/** On how many days of its week it was done before a day. Whatever was done counts, also at another size, or on an excused day. */
export const doneBefore = (spans: readonly RoutineSpan[], day: Day, keptOn: (day: Day) => boolean): number => weekAround(day).filter((d) => d < day && spans.some((s) => covers(s, d)) && keptOn(d)).length;
/** Whether some day of its week asks for so many times a week. */
export const isWeekly = (spans: readonly RoutineSpan[], day: Day): boolean => spans.some((s) => s.perWeek && s.startDate <= addDays(weekStart(day), 6) && (s.endDate === null || s.endDate >= weekStart(day)));

/** Whether a day of such a week counts as asked: it was done and still needed (or the first of a week too short to ask any), or it went by and what is left of the week is too short. */
export const askedOf = ({ before, due, after }: Omit<Week, 'of'>, kept: boolean): boolean => (kept ? before < Math.max(due, 1) : after < due - before);
