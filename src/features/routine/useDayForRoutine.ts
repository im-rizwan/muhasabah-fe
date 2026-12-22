import { useMemo } from 'react';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { usePendingWrites } from '@/sync';
import type { Day } from '@/features/shared/dates';
import { useServerIds } from '@/features/growth/shared/useServerIds';

const nothingOn = (date: Day): DaySummary => ({
  date,
  dailyPrayers: [],
  otherPrayers: [],
  quran: [],
  dhikr: [],
  fasting: [],
  charity: [],
  islamicStudy: [],
  skills: [],
  fitness: [],
  nutrition: [],
  sleep: [],
  fitrahPractices: [],
  tasks: [],
  intentions: [],
  routine: [],
});

/**
 * The day's summary for the routine's circles. While the day can't be read
 * (offline on a cold start) it is what this device has ticked and not sent
 * yet, so a tick shows at once wherever it is made. A thing just added has its
 * server id in the list before the day knows of it, so its ticks follow.
 */
export function useDayForRoutine(day: Day, summary: DaySummary | undefined): DaySummary {
  const nothing = useMemo(() => nothingOn(day), [day]);
  const pending = usePendingWrites(trackingSummaryKeys.day(day), nothing, summary === undefined);
  const resolve = useServerIds();
  const known = summary ?? pending;
  return useMemo(() => {
    if (!known.routine?.some((e) => resolve(e.itemId) !== e.itemId)) return known;
    return { ...known, routine: known.routine.map((e) => ({ ...e, itemId: resolve(e.itemId) })) };
  }, [known, resolve]);
}
