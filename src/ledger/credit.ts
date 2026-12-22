import type { Day } from '@/features/shared/dates';
import { spanOn } from '@/features/routine/credit';
import { weekday } from '@/features/rhythm/dates';
import type { DayRecord, HabitPlan, RoutineSpan, Tick } from './record';

/**
 * How a habit's day is counted, from the day's own record. A habit is done by
 * ticking it or by logging the thing itself, and nobody enters anything twice.
 * The same rules as today's server (track-your-life, core/routine/credit.ts),
 * which this takes the place of.
 */
export interface Credit {
  amount: number;
  target: number;
  /** It falls on this day of the week, in a span that covers it. */
  planned: boolean;
  /** The day reached its size. */
  kept: boolean;
}

/** Jumu'ah takes the place of Dhuhr. */
export const slotOf = (name: string) => (name === 'JUMMAH' ? 'ZUHR' : name);

const sum = <T>(rows: readonly T[] | undefined, n: (row: T) => number): number => {
  let total = 0;
  for (const row of rows ?? []) total += n(row);
  return total;
};
const count = <T>(rows: readonly T[] | undefined, is: (row: T) => boolean): number => sum(rows, (r) => (is(r) ? 1 : 0));

/** How much of it was logged outside the routine that day, in the span's own unit. */
function loggedAmount({ kind, refId }: HabitPlan, span: RoutineSpan, day: DayRecord): number {
  const mine = (id: string) => refId === null || id === refId;
  switch (kind) {
    case 'PRAYERS': {
      const done: string[] = [];
      for (const p of day.prayers ?? []) {
        const slot = slotOf(p.name);
        if (p.status !== 'MISSED' && !done.includes(slot) && (span.prayers as string[]).includes(slot)) done.push(slot);
      }
      return done.length;
    }
    case 'QURAN':
      // Pages and minutes can't be told from a count of verses; that Quran was read can
      return span.unit === 'VERSES' ? sum(day.quran, (q) => q.verses) : span.unit === 'TIMES' ? (day.quran?.length ?? 0) : 0;
    case 'DHIKR':
      if (span.unit === 'COUNT') return sum(day.dhikr, (d) => (mine(d.type) ? d.count : 0));
      return span.unit === 'TIMES' && refId !== null ? count(day.dhikr, (d) => mine(d.type)) : 0;
    case 'OTHER_PRAYER':
      return span.unit === 'RAKAHS' ? sum(day.otherPrayers, (o) => (mine(o.type) ? (o.rakahs ?? 0) : 0)) : count(day.otherPrayers, (o) => mine(o.type));
    case 'FASTING':
      return count(day.fasting, (f) => mine(f.type));
    case 'CHARITY':
      return count(day.charity, (c) => mine(c.type));
    case 'STUDY':
      return span.unit === 'MINUTES' ? sum(day.study, (s) => (mine(s.subject) ? s.minutes : 0)) : count(day.study, (s) => mine(s.subject));
    case 'MOVEMENT':
      return span.unit === 'MINUTES'
        ? sum(day.movement, (m) => (mine(m.activity) && m.unit === 'minutes' ? m.quantity : 0))
        : count(day.movement, (m) => mine(m.activity));
    default:
      return 0;
  }
}

/** Whether it was logged as itself that day, whatever the unit: ticked too, it is still one fast, one sitting. */
export function loggedAsItself({ kind, refId }: HabitPlan, day: DayRecord): boolean {
  const mine = (id: string) => refId === null || id === refId;
  switch (kind) {
    case 'OTHER_PRAYER':
      return !!day.otherPrayers?.some((o) => mine(o.type));
    case 'FASTING':
      return !!day.fasting?.some((f) => mine(f.type));
    case 'CHARITY':
      return !!day.charity?.some((c) => mine(c.type));
    case 'STUDY':
      return !!day.study?.some((s) => mine(s.subject));
    default:
      return false;
  }
}

/** How often one dhikr was logged that day. */
export const dhikrOf = (day: DayRecord, type: string | null): number => (type === null ? 0 : sum(day.dhikr, (d) => (d.type === type ? d.count : 0)));

const NOTHING: DayRecord = {};

/** One habit on one day, or null when no span covers it: before it began, paused, or taken out. */
export function creditOf(habit: HabitPlan, day: Day, record: DayRecord | undefined, tick: Tick | undefined): Credit | null {
  const span = spanOn(habit, day);
  return span && creditIn(habit, span, weekday(day), record, tick);
}

/** The same with its span and day of the week already found: a year of days asks for thousands of these. */
export function creditIn(habit: HabitPlan, span: RoutineSpan, on: number, record: DayRecord | undefined, tick: Tick | undefined): Credit {
  const logs = record ?? NOTHING;
  const amount =
    span.unit === 'STEPS'
      ? count(span.steps, (s) => !!tick?.steps.includes(s.id) || (s.refId !== null && dhikrOf(logs, s.refId) >= s.count))
      : // An amount ticked in another unit (pages before, minutes now) doesn't add up
        loggedAmount(habit, span, logs) + (tick?.unit === span.unit ? tick.amount : 0);
  return { amount, target: span.target, planned: span.days.includes(on), kept: amount >= span.target };
}
