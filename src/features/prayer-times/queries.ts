import { useQuery } from '@tanstack/react-query';
import { isApiError } from '@/api/errors';
import { prayerTimesApi, prayerTimesKeys, type TodayPrayerTimes } from '@/api/prayer-times';
import { stillHere } from '@/services/personal';
import { timesCache } from './device-cache';

/**
 * Today's times as the screens use them. `local` is set when they come from
 * this device because the server couldn't give any (503 with nothing cached
 * there): the screens then show the "Couldn't update" Notice.
 */
export type TimesResult = TodayPrayerTimes & { local?: { savedAt: number } };

export async function fetchTodayTimes(): Promise<TimesResult> {
  const same = stillHere();
  try {
    const times = await prayerTimesApi.today();
    if (same()) timesCache.set(times);
    return times;
  } catch (error) {
    const saved = timesCache.get();
    if (saved && isApiError(error) && error.status === 503) return { ...saved.times, stale: true, local: { savedAt: saved.savedAt } };
    throw error;
  }
}

/** GET /prayer-times/today, starting from the times saved on the device so Today never opens blank. */
export function useTodayTimes(enabled = true) {
  return useQuery<TimesResult>({
    queryKey: prayerTimesKeys.today,
    queryFn: fetchTodayTimes,
    enabled,
    initialData: () => timesCache.get()?.times,
    initialDataUpdatedAt: () => timesCache.get()?.savedAt,
    // The day's times change at midnight and after an adjustment; refetch when the screen asks
    staleTime: 5 * 60_000,
  });
}

export function usePrayerTimesConfig(enabled = true) {
  return useQuery({ queryKey: prayerTimesKeys.config, queryFn: prayerTimesApi.config, enabled });
}

/** The 404, 400 and 503 answers the screens turn into states. */
export type TimesProblem = 'notSet' | 'noLocation' | 'manualIncomplete' | 'serviceDown' | 'other';

export function timesProblem(error: unknown, mode?: 'AUTOMATIC' | 'MANUAL'): TimesProblem | null {
  if (!error) return null;
  if (!isApiError(error)) return 'other';
  if (error.status === 404) return 'notSet';
  if (error.status === 400) return mode === 'MANUAL' ? 'manualIncomplete' : 'noLocation';
  if (error.status === 503) return 'serviceDown';
  return 'other';
}
