import type { Day } from '@/features/shared/dates';
import { addDays, weekday } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import { dayOf } from '../calendar';
import { creditIn, creditOf } from '../credit';
import { sameThing, sizeAlone } from '../gifts';
import { plainText } from '../merge';
import type { Desk } from './desk';

/**
 * A version turned on, changed or ended in the middle of a day takes nothing
 * from what was done on it: where it would, what the day asked is written down
 * first, and the day stays as it was done (gifts.ts). Only around today:
 * earlier days don't change, and a box of a day long gone that is written again
 * would show that something had.
 */
export function steady<A, R>({ ledger, now }: Desk, change: (asked: A) => R): (asked: A) => R {
  return (asked) => {
    const today = dayOf(now());
    const days = [addDays(today, -1), today, addDays(today, 1)].filter((day) => ledger.days.get(day));
    const done = (id: string, day: Day) => {
      const habit = ledger.habits.get(id);
      const real = habit && ledger.real(habit);
      const record = ledger.days.get(day);
      const credit = real && creditOf(real, day, record, record?.ticks?.[id]);
      return credit ? { ...credit, span: spanOn(real, day)! } : null;
    };
    const planned = (id: string, day: Day) => {
      const habit = ledger.habits.get(id);
      return habit ? spanOn(ledger.planned(habit), day) : null;
    };
    const before = days.flatMap((day) =>
      ledger.habits.values().flatMap(({ id }) => {
        const was = done(id, day);
        return was && was.amount > 0 ? [{ id, day, was, plan: planned(id, day) }] : [];
      }),
    );
    const answer = change(asked);
    for (const { id, day, was, plan } of before) {
      const habit = ledger.habits.get(id);
      const is = planned(id, day);
      if (!habit || plainText(is && sizeAlone(is)) === plainText(plan && sizeAlone(plan))) continue;
      const record = ledger.days.get(day);
      const goesOn = is && sameThing(is, was.span) && (!was.kept || creditIn(habit, is, weekday(day), record, record?.ticks?.[id]).kept);
      // The day goes on at its new size. One written down before is over, and must not come back
      if (!goesOn) ledger.hold(id, day, sizeAlone(was.span), now());
      else if (record?.sizes?.[id]) ledger.hold(id, day, sizeAlone(is), now());
    }
    return answer;
  };
}
