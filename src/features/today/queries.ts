import { useQuery } from '@tanstack/react-query';
import { trackingPrayerKeys, trackingPrayersApi, type DailyPrayerLog } from '@/api/tracking-prayers';
import { trackingSummaryApi, trackingSummaryKeys } from '@/api/tracking-summary';
import { addDays } from './date';

// ── Days ────────────────────────────────────────────────────────────────────

/** Today: every tracker for the day in one call. */
export function useDaySummary(day: string) {
  return useQuery({ queryKey: trackingSummaryKeys.day(day), queryFn: () => trackingSummaryApi.day(day) });
}

/** A past day's five prayers (Worship › Salah): the list call with startDate = endDate. */
export function useDailyPrayers(day: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: trackingPrayerKeys.daily(day),
    queryFn: () => trackingPrayersApi.daily(day),
    select: (page): DailyPrayerLog[] => page.items,
  });
}

export function usePrayerLocations() {
  return useQuery({ queryKey: trackingPrayerKeys.locations, queryFn: () => trackingPrayersApi.locations(), staleTime: 10 * 60_000 });
}

/**
 * Back after 2+ quiet days (TD-Return): nothing logged yesterday or the day
 * before, on an account older than that. No count of days away is kept.
 * Null until it's known.
 */
export function useQuietDays(today: string, accountStart: string | null): boolean | null {
  const from = addDays(today, -2);
  const to = addDays(today, -1);
  const eligible = !!accountStart && accountStart <= from;
  const { data } = useQuery({
    queryKey: trackingSummaryKeys.days(from, to),
    queryFn: () => trackingSummaryApi.days(from, to),
    enabled: eligible,
  });
  if (!eligible) return false;
  return data ? data.days.every((d) => d.total === 0) : null;
}
