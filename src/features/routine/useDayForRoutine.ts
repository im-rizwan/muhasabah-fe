import { useMemo } from 'react';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { usePendingWrites } from '@/sync';
import type { Day } from '@/features/shared/dates';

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
 * yet, so a tick shows at once wherever it is made.
 */
export function useDayForRoutine(day: Day, summary: DaySummary | undefined): DaySummary {
  const nothing = useMemo(() => nothingOn(day), [day]);
  const pending = usePendingWrites(trackingSummaryKeys.day(day), nothing, summary === undefined);
  return summary ?? pending;
}
