import type { Day } from '@/features/shared/dates';
import { spanOn } from '@/features/routine/credit';
import { addDays, weekday } from '@/features/rhythm/dates';
import type { Calendar } from './calendar';
import { creditIn } from './credit';
import type { DayRecord, HabitPlan, PlanSize, RoutineSpan, Tick } from './record';

/**
 * What was done stays done, whatever is decided about its day afterwards.
 *
 * - Done at the size it had, and the day got another one: five pages read, and
 *   Ramadan with twenty turned on; pages read, and Travel in minutes. The day
 *   keeps the size it was done at.
 * - Done, and the day doesn't ask for it any more: Travel leaves it out, it was
 *   paused on another phone, Ramadan ended the same day. The day asks nothing
 *   for it, as an excused day does, and what was done counts.
 */
export function asDone(habit: HabitPlan, spans: readonly RoutineSpan[], calendar: Calendar, days: readonly Day[], recordOf: (day: Day) => DayRecord | undefined): readonly RoutineSpan[] {
  const items = calendar.versions.flatMap((v) => v.items.filter((i) => i.id === habit.id));
  const done = new Map<Day, RoutineSpan>();
  for (const day of days) {
    const record = recordOf(day)!;
    const tick = record.ticks?.[habit.id];
    if (!tick && !items.length) continue;
    const span = spanOn({ spans: spans as RoutineSpan[] }, day);
    if (span && (!tick || tick.of === undefined || (tick.unit === span.unit && tick.of === span.target))) continue;
    const usual = spanOn({ spans: habit.spans as RoutineSpan[] }, day);
    const plan = tick ? sizeOf(tick, [usual, ...habit.spans, ...items.flatMap((i) => [i.plan, ...(i.before ?? []).map((b) => b.plan)])]) : usual;
    if (!plan) continue;
    const was = creditIn(habit, plan as RoutineSpan, weekday(day), record, tick);
    if (was.amount <= 0) continue;
    if (span) {
      const is = creditIn(habit, span, weekday(day), record, tick);
      if (is.kept || (!was.kept && is.amount > 0)) continue;
    }
    const { excused: _excused, ...size } = plan as RoutineSpan;
    done.set(day, { ...size, startDate: day, endDate: day, ...(!span || span.excused ? { excused: true as const } : null) });
  }
  return done.size ? withDays(spans, done) : spans;
}

/** The size a day was ticked at: the plan that asked for it, or the nearest one there still is. */
function sizeOf(tick: Tick, plans: (PlanSize | null | undefined)[]): PlanSize | undefined {
  const same = plans.filter((p): p is PlanSize => p?.unit === tick.unit);
  const plan = same.find((p) => p.target === tick.of) ?? same[0];
  if (plan) return tick.of === undefined || tick.unit === 'STEPS' ? plan : { ...plan, target: tick.of };
  return tick.of === undefined || tick.unit === 'STEPS' ? undefined : { unit: tick.unit, target: tick.of, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] };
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
