import type { Goal } from '@/api/routine';
import { addDays, eachDay } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import { milestonesAt } from '@/features/routine/logic';
import type { Day } from '@/features/shared/dates';
import { creditOf } from './credit';
import type { DayRecord, HabitPlan } from './record';

/** A goal as it is kept: how far it has come is always worked out, so an entry undone is undone in the goal too. */
export type GoalPlan = Omit<Goal, 'value' | 'reachedOn' | 'milestones'>;

/**
 * How far a goal has come, and the day each milestone was reached, from what
 * was logged. `today`: the last day anything can count for is the one after it
 * (a device's day can be ahead of another's).
 */
export function goalView(goal: GoalPlan, habit: HabitPlan | undefined, dayOf: (day: Day) => DayRecord | undefined, today: Day): Goal {
  if (goal.kind === 'STEPS') {
    const milestones = goal.steps.map((s, i) => ({ at: i + 1, title: s.title, reachedOn: s.doneOn }));
    return { ...goal, value: goal.steps.filter((s) => s.doneOn).length, reachedOn: lastOf(milestones), milestones };
  }
  const marks = milestonesAt(goal.target);
  const reached = new Map<number, Day>();
  let value = 0;
  if (habit) {
    const last = [goal.endDate, goal.endedOn, addDays(today, 1)].filter((d): d is Day => d !== null).sort()[0]!;
    for (const day of eachDay(goal.startDate, last)) {
      const record = dayOf(day);
      const credit = creditOf(habit, day, record, record?.ticks?.[habit.id]);
      if (!credit) continue;
      // Days counted in another unit (pages before, minutes now) don't add up
      const more = goal.kind === 'KEEP' ? (credit.kept ? 1 : 0) : spanOn(habit, day)?.unit === goal.unit ? credit.amount : 0;
      if (!more) continue;
      value += more;
      for (const at of marks) if (value >= at && !reached.has(at)) reached.set(at, day);
    }
  }
  const milestones = marks.map((at) => ({ at, title: null, reachedOn: reached.get(at) ?? null }));
  return { ...goal, value, reachedOn: lastOf(milestones), milestones };
}

/** The day the last of them was reached, once all are. */
function lastOf(milestones: Goal['milestones']): Day | null {
  const days = milestones.map((m) => m.reachedOn);
  return days.every((d) => d !== null) ? ((days as Day[]).sort()[days.length - 1] ?? null) : null;
}
