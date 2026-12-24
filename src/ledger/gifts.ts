import type { Day } from '@/features/shared/dates';
import { spanOn } from '@/features/routine/credit';
import { addDays, weekday } from '@/features/rhythm/dates';
import type { Calendar } from './calendar';
import { creditIn } from './credit';
import { plainText } from './merge';
import { sameWord } from './words';
import type { DayRecord, HabitPlan, PlanSize, RoutineSpan, Tick } from './record';

/**
 * What was done stays done, whatever is decided about its day afterwards.
 *
 * - Once something was done on a day, a version turned on, changed or ended
 *   that day settles what the day asks, and it is written down (`sizes`,
 *   server/steady.ts). It stays so for the rest of the day, whatever is ticked,
 *   unticked or logged on it.
 * - Ticked on a device that hadn't seen such a change, the tick says what the
 *   day asked. Done at that size, or in something else than the day counts now,
 *   the day keeps it.
 * - Done on a day that doesn't ask for it any more (Travel leaves it out, it was
 *   paused on another phone, Ramadan ended): the day asks nothing for it, as an
 *   excused day does, and what was done counts.
 */
export function asDone(habit: HabitPlan, spans: readonly RoutineSpan[], calendar: Calendar, days: readonly Day[], recordOf: (day: Day) => DayRecord | undefined): readonly RoutineSpan[] {
  const items = calendar.versions.flatMap((v) => v.items.filter((i) => i.id === habit.id));
  const own = new Map<Day, RoutineSpan>();
  for (const day of days) {
    const record = recordOf(day)!;
    const tick = record.ticks?.[habit.id];
    const held = record.sizes?.[habit.id];
    if (!tick && !held && !items.length) continue;
    const span = spanOn({ spans: spans as RoutineSpan[] }, day);
    const done = (plan: PlanSize) => creditIn(habit, plan as RoutineSpan, weekday(day), record, tick);
    let plan: PlanSize | undefined | null;
    // What was said last holds, and a tick can say the same. One in something else can't have been done at the size written down
    if (held && (!tick || (fits(tick, held.plan) && ((tick.changed ?? 0) <= held.changed || tick.of === held.plan.target)))) {
      plan = held.plan;
      if (span ? sameSize(plan, span) : done(plan).amount <= 0) continue;
    } else {
      // Ticked in the plan that is there still, a change of that plan's size is the person's own
      if (span && (!tick || tick.of === undefined || tick.version === span.versionId)) continue;
      const usual = spanOn({ spans: habit.spans as RoutineSpan[] }, day);
      plan = tick ? sizeOf(tick, [usual, ...habit.spans, ...items.flatMap((i) => [i.plan, ...(i.before ?? []).map((b) => b.plan)])]) : usual;
      if (!plan) continue;
      const was = done(plan);
      if (was.amount <= 0 || (span && sameThing(plan, span) && (!was.kept || done(span).kept))) continue;
    }
    own.set(day, { ...sizeAlone(plan), startDate: day, endDate: day, ...(!span || span.excused ? { excused: true as const } : null) });
  }
  return own.size ? withDays(spans, own) : spans;
}

/** Whether two sizes count the same thing. A list is its steps. */
export const sameThing = (a: PlanSize, b: PlanSize): boolean =>
  a.unit === b.unit && sameWord(a.word, b.word) && (a.unit !== 'STEPS' || (a.steps.length === b.steps.length && a.steps.every((s) => b.steps.some((t) => t.id === s.id))));
const fits = (tick: Tick, plan: PlanSize) => tick.unit === plan.unit && sameWord(tick.word, plan.word) && tick.steps.every((id) => plan.steps.some((s) => s.id === id));

export const sameSize = (a: PlanSize, b: PlanSize): boolean => plainText(sizeAlone(a)) === plainText(sizeAlone(b));

/** A plan's size without its days and where it came from. */
export function sizeAlone(plan: PlanSize): PlanSize {
  const { startDate: _start, endDate: _end, excused: _excused, versionId: _version, ...size } = plan as RoutineSpan;
  return size;
}

/** What a day asked when it was ticked: the plan that did, or the nearest one there still is. */
function sizeOf(tick: Tick, plans: (PlanSize | null | undefined)[]): PlanSize | undefined {
  const same = plans.filter((p): p is PlanSize => !!p && fits(tick, p));
  const plan = same.find((p) => p.target === tick.of) ?? same[0];
  if (tick.of === undefined || tick.unit === 'STEPS') return plan;
  return plan ? { ...plan, target: tick.of } : { unit: tick.unit, target: tick.of, ...(tick.word ? { word: tick.word } : null), days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] };
}

/** The same spans with some days of their own in between. */
function withDays(spans: readonly RoutineSpan[], days: ReadonlyMap<Day, RoutineSpan>): RoutineSpan[] {
  const own = [...days.keys()].sort();
  const cut = spans.flatMap((span) => {
    if (span.endDate !== null && span.endDate < span.startDate) return [span];
    const parts: RoutineSpan[] = [];
    let from = span.startDate;
    for (const day of own) {
      if (day < from) continue;
      if (span.endDate !== null && day > span.endDate) break;
      if (day > from) parts.push({ ...span, startDate: from, endDate: addDays(day, -1) });
      from = addDays(day, 1);
    }
    if (span.endDate === null || from <= span.endDate) parts.push({ ...span, startDate: from });
    return parts;
  });
  return [...cut, ...days.values()].sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
}
