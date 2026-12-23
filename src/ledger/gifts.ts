import type { Day } from '@/features/shared/dates';
import { spanOn } from '@/features/routine/credit';
import { addDays, weekday } from '@/features/rhythm/dates';
import { saidOn, versionOf, type Calendar } from './calendar';
import { creditIn } from './credit';
import type { DayRecord, HabitPlan, PlanSize, RoutineSpan } from './record';

/**
 * What was done on a day that turned out not to ask for it: Quran read in the
 * morning, and Travel, which leaves it out, turned on at noon; Tarawih prayed,
 * and Ramadan ended the same day. It still counts, in its goals and in Rhythm,
 * and the day asks nothing for it, as on an excused day.
 */
export function withGifts(habit: HabitPlan, spans: readonly RoutineSpan[], calendar: Calendar, days: readonly Day[], recordOf: (day: Day) => DayRecord | undefined): readonly RoutineSpan[] {
  const items = calendar.versions.flatMap((v) => v.items.filter((i) => i.id === habit.id));
  if (!items.length) return spans;
  const only = items.some((i) => i.only);
  const gifts: RoutineSpan[] = [];
  for (const day of days) {
    if (spanOn({ spans: spans as RoutineSpan[] }, day)) continue;
    const usual = spanOn({ spans: habit.spans as RoutineSpan[] }, day);
    const record = recordOf(day)!;
    const tick = record.ticks?.[habit.id];
    // Only in a version, it can be logged as itself all year. That's a gift only on the day the version ended
    const ended = only && !usual && versionItemOn(habit.id, calendar, addDays(day, -1));
    if (!usual && !(only && (tick || ended))) continue;
    // In the size it was ticked in: the usual one, or one that a version had
    const sizes = [usual, ended, habit.spans[habit.spans.length - 1], ...items.map((i) => i.plan)].filter((p): p is RoutineSpan => !!p);
    const plan = (tick && sizes.find((p) => p.unit === tick.unit)) ?? sizes[0]!;
    if (creditIn(habit, plan, weekday(day), record, tick).amount <= 0) continue;
    gifts.push({ ...plan, startDate: day, endDate: day, excused: true });
  }
  return gifts.length ? [...spans, ...gifts].sort((a, b) => (a.startDate < b.startDate ? -1 : 1)) : spans;
}

function versionItemOn(habit: string, calendar: Calendar, day: Day): PlanSize | null | undefined {
  return saidOn(versionOf(calendar, day)?.items.find((i) => i.id === habit), day);
}
