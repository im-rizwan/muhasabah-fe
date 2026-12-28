import { routineOn, sizeWords } from '@/features/routine/logic';
import { shiftDay, type Day } from '@/features/shared/dates';

/** The app may stay closed for some days; after them the button is left out. */
const DAYS = 4;
/** Enough to change from one pause to the next. */
const MOST = 5;

/**
 * What of their own routine is still open, by day, as the pause names it: "Walk, 20 min".
 * On the days to come nothing is done yet; what is ticked there is known once the app was open.
 */
export function insteadOn(items: Parameters<typeof routineOn>[0], today: Day, summary: Parameters<typeof routineOn>[2]): Record<Day, string[]> {
  const days: Record<Day, string[]> = {};
  for (let i = 0; i < DAYS; i += 1) {
    const day = shiftDay(today, i);
    const open = routineOn(items, day, i === 0 ? summary : undefined).filter(({ credit }) => credit.planned && !credit.kept && !credit.span.excused);
    if (open.length) days[day] = open.slice(0, MOST).map(({ item, credit }) => [item.name, sizeWords(credit.span)].filter(Boolean).join(', '));
  }
  return days;
}
