import { addDays, weekStart } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { leftOut } from './falls';
import { plainText } from './merge';
import { sameWord } from './words';
import type { CalendarRecord, ExcusedRow, HabitPlan, PlanSize, RoutineSpan, SwitchRow, VersionItem, VersionRecord } from './record';

/**
 * What a habit asks for on each day, once the person's other routines and the
 * excused days are worked in. Everything that counts (Today, Rhythm, goals,
 * the reminders) reads these spans and needs to know nothing else, so no two
 * of them can disagree about a day.
 *
 * - The main routine is always on, and nothing takes from it. Beside it any number of others can be on (kept as
 *   `version` records, see record.ts), each from a day on and up to a day, or with no end.
 * - Another routine adds what is only in it (`only`). A habit that is in two of them is there once, and asks for
 *   what the one that asks more does (`asksAll`).
 * - Before `beside` it was otherwise: one version at most was on, of two the one turned on later, and it could make
 *   a habit smaller or leave it out. Those days stay as they were counted.
 * - A past day keeps what a routine said then (`before`), whatever is changed later, also once it's removed.
 * - On an excused day everything can still be done and logged, and nothing is asked.
 */
export interface Calendar {
  /** Removed ones too: the days they were on stay as they were. */
  versions: readonly VersionRecord[];
  /** The one turned on last is first. */
  switches: readonly SwitchOn[];
  excused: readonly ExcusedRow[];
  /** The first day on which they are on side by side; null: no day yet. */
  beside: Day | null;
}
/** A row as it counts: one that goes on until it's turned off has no end. */
export type SwitchOn = Omit<SwitchRow, 'end' | 'open'> & { end: Day | null };
/**
 * It goes on until it's turned off. Kept with a last day all the same, for the
 * apps before this one, and `open` names that day: once one of those gave it
 * another last day, or ended it, the two differ, and that day counts.
 */
export const isOpen = (s: SwitchRow): boolean => s.open !== undefined && s.open === s.end;

const live = <T extends { dropped?: number }>(rows: readonly T[] | undefined): T[] => (rows ?? []).filter((r) => r.dropped === undefined);
export const calendarOf = (record: CalendarRecord | undefined, versions: readonly VersionRecord[]): Calendar => ({
  versions,
  switches: live(record?.switches)
    // Turned on here while another device removed it: it ended on the day it was removed
    .map((s) => cutAt(asCounted(s), versions.find((v) => v.id === s.version)))
    .filter((s) => s.end === null || s.start <= s.end)
    .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1)),
  excused: live(record?.excused).sort((a, b) => (a.start < b.start ? -1 : 1)),
  // Two devices can each have begun it: the day of the first holds
  beside: live(record?.beside).map((b) => b.from).sort()[0] ?? null,
});

const asCounted = ({ open: _open, ...s }: SwitchRow): SwitchOn => (_open !== undefined && _open === s.end ? { ...s, end: null } : s);
const cutAt = (s: SwitchOn, version: VersionRecord | undefined): SwitchOn => {
  if (version?.dropped === undefined || version.became) return s;
  const removed = version.removed ?? dayOf(version.dropped);
  return s.end === null || s.end >= removed ? { ...s, end: addDays(removed, -1) } : s;
};
/** The day of a moment, in UTC: for what doesn't say its day. */
export const dayOf = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

const isOn = (s: { start: Day; end: Day | null }, day: Day) => s.start <= day && (s.end === null || s.end >= day);
/** The version that was on, on a day before they were on side by side. */
const versionOf = (calendar: Calendar, day: Day): VersionRecord | undefined => {
  const on = calendar.switches.find((s) => isOn(s, day));
  return on && calendar.versions.find((v) => v.id === on.version);
};
/** The routines that are on beside the main one, the one made first before the others. */
const othersOn = (calendar: Calendar, day: Day): VersionRecord[] => {
  const on = new Set(calendar.switches.filter((s) => isOn(s, day)).map((s) => s.version));
  return calendar.versions.filter((v) => on.has(v.id)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
};

const everyDay = (p: PlanSize) => p.days.length === 7 && !p.perWeek && !p.every && !p.month;
/** Whether the days of one plan are at least the other's. */
function daysOfBoth(more: PlanSize, less: PlanSize): boolean {
  if (everyDay(more)) return true;
  const set = ({ days, perWeek, every, month }: PlanSize) => plainText({ days: [...days].sort(), perWeek, every, month });
  if (set(more) === set(less)) return true;
  if (more.every || more.month || less.every || less.month) return false;
  if (more.perWeek) return !!less.perWeek && more.perWeek >= less.perWeek;
  return less.perWeek ? more.days.length >= less.perWeek : less.days.every((d) => more.days.includes(d));
}
/** Whether whoever does what one plan asks has done all that the other asks: as much of the same thing, on all of its days. */
export function asksAll(more: PlanSize, less: PlanSize): boolean {
  if (more.unit !== less.unit || !sameWord(more.word, less.word) || more.target < less.target) return false;
  if (!less.steps.every((s) => more.steps.some((t) => t.id === s.id && t.count >= s.count))) return false;
  return daysOfBoth(more, less);
}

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
  if (calendar.beside) cuts.add(calendar.beside);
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
  const asked = (kinds: readonly (string | undefined)[]) =>
    plan && { ...plan, ...(versionId ? { versionId } : null), ...(isExcused(calendar, day) ? { excused: true as const } : null), ...(habit.kind === 'FASTING' && kinds.includes('RAMADAN') ? { ramadan: true as const } : null) };
  if (calendar.beside && day >= calendar.beside) {
    const main = plan;
    const others = habit.kind === 'PRAYERS' ? [] : othersOn(calendar, day);
    for (const v of others) {
      const item = v.items.find((i) => i.id === habit.id);
      const said = saidOn(item, day);
      // One that rests in the main routine rests, unless it is only here
      if (!said || !(main || item!.only) || (plan && (asksAll(plan, said) || !asksAll(said, plan)))) continue;
      plan = said;
      versionId = v.id;
    }
    return asked(others.map((v) => v.kind));
  }
  const on = habit.kind === 'PRAYERS' ? undefined : versionOf(calendar, day);
  const item = on?.items.find((i) => i.id === habit.id);
  const said = saidOn(item, day);
  if (said !== undefined && (plan || item!.only)) {
    plan = said;
    versionId = on!.id;
  }
  return asked([on?.kind]);
}

/** Why a habit that has a size asks for nothing on a day: it's excused, or the version of then left it out. */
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
