/**
 * How a routine item's day is counted. An item is ticked on Today (a
 * RoutineEntry) or by logging the thing itself (a Quran, dhikr, study log …):
 * both count towards the day, and nobody has to enter anything twice.
 *
 * The server works its goals and Rhythm's numbers out with the same rules
 * (track-your-life, src/core/routine/credit.ts): change them together.
 */
import type { RoutineEntry, RoutineItem, RoutineSpan, RoutineUnit } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import type { Day } from '@/features/shared/dates';
import { askedOf } from '@/ledger/calendar';
<<<<<<< HEAD
import { fallsOn } from '@/ledger/falls';
=======
import { asksOn, leftOut } from '@/ledger/falls';
>>>>>>> feat/own-lists

/** The span that covers a day; null before it began, while paused, or once taken out. */
export function spanOn(item: Pick<RoutineItem, 'spans'>, day: Day): RoutineSpan | null {
  return item.spans.find((s) => s.startDate <= day && (s.endDate === null || s.endDate >= day)) ?? null;
}

/** The size it has when no version is on, or had when it was paused or taken out. */
export function latestSpan(item: Pick<RoutineItem, 'spans' | 'usual'>): RoutineSpan {
  return item.usual ?? item.spans[item.spans.length - 1]!;
}

const slotOf = (name: string) => (name === 'JUMMAH' ? 'ZUHR' : name);
const sum = <T>(rows: readonly T[], n: (row: T) => number): number => rows.reduce((total, row) => total + n(row), 0);

/** The dhikr count logged for one type that day. */
function dhikrOf(day: DaySummary, refId: string): number {
  return sum(
    day.dhikr.filter((d) => d.dhikrType?.id === refId),
    (d) => d.count
  );
}

/** How much of the item was logged elsewhere that day, in the span's own unit. */
export function loggedAmount(item: Pick<RoutineItem, 'kind' | 'refId'>, span: RoutineSpan, day: DaySummary | undefined): number {
  if (!day) return 0;
  const mine = (id: string | undefined) => item.refId === null || id === item.refId;
  switch (item.kind) {
    case 'PRAYERS': {
      const chosen = new Set<string>(span.prayers);
      return new Set(day.dailyPrayers.filter((p) => p.prayerStatus?.name !== 'MISSED').map((p) => slotOf(p.prayerName)).filter((s) => chosen.has(s))).size;
    }
    case 'QURAN':
      // Pages and minutes can't be told from a count of verses, so a Quran log
      // doesn't fill them in; it does show that Quran was read (TIMES)
      if (span.unit === 'VERSES') return sum(day.quran, (q) => q.versesCount);
      return span.unit === 'TIMES' ? day.quran.length : 0;
    case 'DHIKR':
      if (span.unit === 'COUNT') return sum(day.dhikr.filter((d) => mine(d.dhikrType?.id)), (d) => d.count);
      return span.unit === 'TIMES' && item.refId !== null ? day.dhikr.filter((d) => mine(d.dhikrType?.id)).length : 0;
    case 'OTHER_PRAYER': {
      const rows = day.otherPrayers.filter((o) => mine(o.otherPrayerType?.id));
      return span.unit === 'RAKAHS' ? sum(rows, (o) => o.rakahs ?? 0) : rows.length;
    }
    case 'FASTING':
      return day.fasting.filter((f) => mine(f.fastingType?.id)).length;
    case 'CHARITY':
      return day.charity.filter((c) => mine(c.charityType?.id)).length;
    case 'STUDY': {
      const rows = day.islamicStudy.filter((s) => mine(s.subject?.id));
      return span.unit === 'MINUTES' ? sum(rows, (s) => s.durationMins) : span.unit === 'TIMES' ? rows.length : 0;
    }
    case 'MOVEMENT': {
      const rows = day.fitness.filter((f) => mine(f.fitnessActivity?.id));
      const measured = MOVED_IN[span.unit];
      return measured ? sum(rows, (f) => (f.quantityUnit === measured ? f.quantity : 0)) : span.unit === 'TIMES' ? rows.length : 0;
    }
    case 'SLEEP':
      return span.unit === 'MINUTES' ? sum(day.sleep, (s) => Math.max(0, Math.round((Date.parse(s.wakeupTime) - Date.parse(s.bedtime)) / 60_000))) : day.sleep.length;
    case 'FOOD':
      return span.unit === 'TIMES' ? day.nutrition.filter((f) => mine(f.nutritionFood?.id)).length : 0;
    case 'SKILL':
      return span.unit === 'TIMES' ? day.skills.filter((s) => mine(s.skill?.id)).length : 0;
    case 'CARE':
      return day.fitrahPractices.filter((f) => f.practices?.some((p) => mine(p.practice?.id))).length;
    default:
      return 0;
  }
}

/** The unit of a movement log that a habit's own unit is. */
const MOVED_IN: Partial<Record<RoutineUnit, string>> = { MINUTES: 'minutes', KM: 'km', LAPS: 'laps', REPS: 'reps', WALKED: 'steps' };

/** The steps whose dhikr was logged often enough elsewhere: done without a tick. */
export function loggedSteps(span: RoutineSpan, day: DaySummary | undefined): string[] {
  if (!day) return [];
  return span.steps.filter((s) => s.refId !== null && dhikrOf(day, s.refId) >= s.count).map((s) => s.id);
}

export interface DayCredit {
  span: RoutineSpan;
  /** Everything done that day, in the span's unit. */
  amount: number;
  /** Of it, what was logged elsewhere; a tick can't take that back. */
  logged: number;
  target: number;
  /** Ids of the steps done (a list only). */
  steps: string[];
  /** It is asked today: it falls on this day, or the rest of this week would be too short for it. */
  planned: boolean;
  /** For so many times a week: the days done this week, this one too, and how many it is asked. */
  week?: { done: number; of: number };
  /** The day reached its size. */
  kept: boolean;
}

/** One item on one day, or null when it wasn't part of the routine that day. */
export function creditDay(item: RoutineItem, day: Day, summary: DaySummary | undefined): DayCredit | null {
  const span = spanOn(item, day);
  if (!span) return null;
  const entry = entryOf(summary, item.id);
  let steps: string[] = [];
  let logged: number;
  let amount: number;
  if (span.unit === 'STEPS') {
    const elsewhere = loggedSteps(span, summary);
    const done = new Set([...elsewhere, ...(entry?.steps ?? [])]);
    steps = span.steps.filter((s) => done.has(s.id)).map((s) => s.id);
    logged = elsewhere.length;
    amount = steps.length;
  } else {
    logged = loggedAmount(item, span, summary);
    // An amount ticked in another unit (pages before, minutes now) doesn't add up
    amount = logged + (entry?.unit === span.unit ? entry.amount : 0);
  }
  const kept = amount >= span.target;
  const credit = { span, amount, logged, target: span.target, steps, kept };
  const week = span.perWeek && !span.excused ? summary?.weeks?.find((w) => w.itemId === item.id) : undefined;
<<<<<<< HEAD
  if (week) return { ...credit, planned: askedOf({ after: 6, due: week.of, ...week }, kept), week: { done: week.before + (kept ? 1 : 0), of: week.of } };
  return { ...credit, planned: !span.excused && fallsOn(span, day) };
=======
  if (week) return { ...credit, planned: !leftOut(item.kind, day, span.ramadan) && askedOf({ after: 6, due: week.of, ...week }, kept), week: { done: week.before + (kept ? 1 : 0), of: week.of } };
  return { ...credit, planned: asksOn(item.kind, span, day) };
>>>>>>> feat/own-lists
}

export function entryOf(summary: DaySummary | undefined, itemId: string): RoutineEntry | undefined {
  return summary?.routine?.find((e) => e.itemId === itemId);
}
