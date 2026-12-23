import type { Day } from '@/features/shared/dates';
import { addDays } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import { dayOf } from '../calendar';
import { creditOf } from '../credit';
import type { Desk } from './desk';

/**
 * What is logged as itself (verses in the Quran log) has no tick that says the
 * size its day had. So when a change of the plan would take from what was done
 * today, the size is written down first, and the day stays as it was done
 * (gifts.ts). Only around today: earlier days don't change, and a box of a day
 * long gone that is written again would show that something had.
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
    const before = days.flatMap((day) =>
      ledger.habits.values().flatMap(({ id }) => {
        const was = ledger.days.get(day)!.ticks?.[id] ? null : done(id, day);
        return was && was.amount > 0 ? [{ id, day, was }] : [];
      }),
    );
    const answer = change(asked);
    for (const { id, day, was } of before) {
      const is = done(id, day);
      if (is && is.amount >= was.amount && (is.kept || !was.kept)) continue;
      if (ledger.habits.get(id)) ledger.tick(id, day, { amount: 0, unit: was.span.unit, steps: [], of: was.target, changed: now() }, now());
    }
    return answer;
  };
}
