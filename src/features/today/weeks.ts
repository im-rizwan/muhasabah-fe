import { useMemo, useState } from 'react';
import type { DayCell } from '@/components/ui/DayCells';
import { CELLS, WEEKS } from '@/components/ui/day-zoom';
import { useFirstDay, useRangeInsights } from '@/features/rhythm/queries';
import { dayMap, everythingLevel, SHADE_WORDS, type InsightDay } from '@/features/rhythm/shades';
import type { RoutineCalendar } from '@/api/schemas';
import { excusedOn } from '@/features/routine/versions';
import { fromDay, longDay, shiftDay, weekStart, type Day } from '@/features/shared/dates';
import { format } from 'date-fns';

/** The first day of the weeks that Slide can step back to: this week is the last of them. */
export const weeksFrom = (today: Day): Day => shiftDay(weekStart(today), -7 * (WEEKS - 1));

/**
 * The days of the last five weeks, shaded as Rhythm shades them. Nothing here
 * sums up what wasn't done: a day with nothing on it is only a light one, an
 * excused day says so, and before day one there is nothing at all.
 */
export function dayCells(today: Day, days: readonly InsightDay[], firstDay: Day | null, calendar: RoutineCalendar | undefined): DayCell[] {
  const logged = dayMap(days);
  const from = weeksFrom(today);
  return Array.from({ length: CELLS }, (_, k): DayCell => {
    const day = shiftDay(from, k);
    const level = everythingLevel(logged.get(day)?.areas.length ?? 0);
    const kind = day > today ? 'ahead' : firstDay && day < firstDay ? 'before' : 'past';
    const words = kind === 'ahead' ? 'Still to come' : level ? SHADE_WORDS[level] : excusedOn(calendar, day) ? 'An excused day' : day === today ? 'Today' : SHADE_WORDS[0];
    return { day, kind, level: kind === 'past' ? level : 0, name: day === today ? `Today, ${longDay(day)}` : longDay(day), short: format(fromDay(day), 'EEE d MMM'), words };
  });
}

/**
 * The same, from what is on the device. `on`: not before Today has settled, so
 * that it opens without this. Read once then, and again only while the weeks
 * are looked at (`open`): logging on Today must not cost it each time.
 */
export function useWeeks(today: Day, calendar: RoutineCalendar | undefined, on: boolean, open: boolean): DayCell[] | null {
  const firstDay = useFirstDay();
  const [has, setHas] = useState(false);
  const { data } = useRangeInsights(weeksFrom(today), today, on && (open || !has));
  if (data && !has) setHas(true);
  return useMemo(() => (on ? dayCells(today, data?.days ?? [], firstDay, calendar) : null), [on, today, data, firstDay, calendar]);
}
