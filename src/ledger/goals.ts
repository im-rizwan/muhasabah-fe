import type { Goal } from '@/api/routine';
import { addDays, eachDay, weekday } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import { milestonesAt } from '@/features/routine/logic';
import type { Day } from '@/features/shared/dates';
import { restsOn, type Calendar } from './calendar';
import { sameWord } from './words';
import { creditIn, creditInWeek } from './credit';
import type { DayRecord, HabitPlan } from './record';

/** A goal as it is kept: how far it has come is always worked out, so an entry undone is undone in the goal too. */
export type GoalPlan = Omit<Goal, 'value' | 'reachedOn' | 'milestones' | 'pausedDays'>;

/** What a goal is counted from: its habits as they really are each day, and as they usually are, to tell a day it stood still. */
export interface GoalHabits {
  real: readonly HabitPlan[];
  usual: readonly HabitPlan[];
  calendar: Calendar;
}

/**
 * How far a goal has come, and the day each milestone was reached, from what
 * was logged. `today`: the last day anything can count for is the one after it
 * (a device's day can be ahead of another's).
 *
 * About several habits, a day counts once everything asked of it that day was
 * done, and a total adds up what is counted in the same unit.
 */
export function goalView(goal: GoalPlan, { real, usual, calendar }: GoalHabits, dayOf: (day: Day) => DayRecord | undefined, today: Day): Goal {
  if (goal.kind === 'STEPS') {
    const milestones = goal.steps.map((s, i) => ({ at: i + 1, title: s.title, reachedOn: s.doneOn }));
    return { ...goal, value: goal.steps.filter((s) => s.doneOn).length, reachedOn: lastOf(milestones), milestones };
  }
  const marks = milestonesAt(goal.target);
  const reached = new Map<number, Day>();
  let value = 0;
  let paused = 0;
  if (real.length) {
    const last = [goal.endDate, goal.endedOn, addDays(today, 1)].filter((d): d is Day => d !== null).sort()[0]!;
    for (const day of eachDay(goal.startDate, last)) {
      const on = weekday(day);
      const rows = real.flatMap((habit) => {
        const span = spanOn(habit, day);
        return span ? [{ span, credit: span.perWeek ? creditInWeek(habit, span, day, on, dayOf) : creditIn(habit, span, on, dayOf(day), dayOf(day)?.ticks?.[habit.id]) }] : [];
      });
      // A day it was done on all the same is no day it stood still
      const still = usual.map((h, i) => restsOn(h, calendar, day) || (goal.kind === 'REACH' && inOtherUnit(real[i]!, day, goal)));
      if (day <= today && !rows.some((r) => r.credit.kept) && still.some(Boolean) && usual.every((h, i) => still[i] || !spanOn(h, day))) paused += 1;
      const asked = rows.filter((r) => r.credit.planned);
      const more =
        goal.kind === 'KEEP'
          ? real.length === 1
            ? rows[0]?.credit.kept
              ? 1
              : 0
            : rows.some((r) => r.credit.kept) && asked.every((r) => r.credit.kept)
              ? 1
              : 0
          : // Days counted in another unit (pages before, minutes now) don't add up
            rows.reduce((n, { span, credit }) => n + (span.unit === goal.unit && sameWord(span.word, goal.word) ? credit.amount : 0), 0);
      if (!more) continue;
      value += more;
      for (const at of marks) if (value >= at && !reached.has(at)) reached.set(at, day);
    }
  }
  const milestones = marks.map((at) => ({ at, title: null, reachedOn: reached.get(at) ?? null }));
  return { ...goal, value, reachedOn: lastOf(milestones), milestones, ...(paused ? { pausedDays: paused } : null) };
}

/** A version that counts something else (minutes, for a goal in pages) leaves a goal where it is. */
function inOtherUnit(habit: HabitPlan, day: Day, goal: GoalPlan): boolean {
  const span = spanOn(habit, day);
  return !!span?.versionId && span.unit !== goal.unit;
}

/** The day the last of them was reached, once all are. */
function lastOf(milestones: Goal['milestones']): Day | null {
  const days = milestones.map((m) => m.reachedOn);
  return days.every((d) => d !== null) ? ((days as Day[]).sort()[days.length - 1] ?? null) : null;
}
