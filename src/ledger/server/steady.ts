import type { Day } from '@/features/shared/dates';
import { addDays, weekday } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import { dayOf } from '../calendar';
import { creditIn } from '../credit';
import { sameSize, sameThing, sizeAlone } from '../gifts';
import type { HabitRecord, RoutineSpan } from '../record';
import type { Desk } from './desk';

/**
 * A version turned on, changed or ended in the middle of a day takes nothing
 * from what was done on it. What the day asks is settled here, once, and
 * written down (gifts.ts): what it asked, where the change would take from what
 * was done, and otherwise the new size, with what was done so far. Only around
 * today: earlier days don't change, and a box of a day long gone that is
 * written again would show that something had.
 */
export function steady<A, R>({ ledger, now }: Desk, change: (asked: A) => R): (asked: A) => R {
  return (asked) => {
    const today = dayOf(now());
    const days = [addDays(today, -1), today, addDays(today, 1)].filter((day) => ledger.days.get(day));
    const planned = (id: string, day: Day) => {
      const habit = ledger.habits.get(id);
      return habit ? spanOn(ledger.planned(habit), day) : null;
    };
    const credit = (habit: HabitRecord, span: RoutineSpan, day: Day) => creditIn(habit, span, weekday(day), ledger.days.get(day), ledger.days.get(day)?.ticks?.[habit.id]);
    const before = days.flatMap((day) =>
      ledger.habits.values().flatMap((habit) => {
        const { id } = habit;
        const span = spanOn(ledger.real(habit), day);
        const done = span && credit(habit, span, day);
        return (done && done.amount > 0) || ledger.days.get(day)!.sizes?.[id] ? [{ id, day, span, done, plan: planned(id, day) }] : [];
      }),
    );
    const answer = change(asked);
    for (const { id, day, span, done, plan } of before) {
      const habit = ledger.habits.get(id);
      const is = planned(id, day);
      if (!habit || (is && plan ? sameSize(is, plan) : is === plan)) continue;
      if (!span || !done || done.amount <= 0) {
        // Nothing to keep: it goes on as the day asks now
        if (is) ledger.hold(id, day, sizeAlone(is), now());
        continue;
      }
      const goesOn = is && sameThing(is, span) && (!done.kept || credit(habit, is, day).kept);
      ledger.hold(id, day, sizeAlone(goesOn ? is : span), now());
    }
    return answer;
  };
}
