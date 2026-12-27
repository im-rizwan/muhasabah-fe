import { useMemo } from 'react';
import { usePrayerTimesConfig, useTodayTimes } from '@/features/prayer-times/queries';
import { prayerKey } from '@/features/reminders/plan';
import { placeOf } from '@/features/reminders/schedule';
import { useCalendar } from '@/features/routine/queries';
import { excusedOn } from '@/features/routine/versions';
import { usePendingLogs } from '@/features/today/DayPrayers';
import { localDay } from '@/features/today/date';
import { logsBySlot, type Slot } from '@/features/today/prayers';
import { useDaySummary } from '@/features/today/queries';
import { useNow } from '@/features/today/useNow';
import type { useAuthStore } from '@/store/auth';
import type { PrayerKnown } from './plan';
import { prayerTimes } from './prayers';

type User = NonNullable<ReturnType<typeof useAuthStore.getState>['user']>;

/**
 * What the pause may know of someone's prayers: when each is in, and which are
 * logged today. Read from what the app has at hand, and kept on this phone with
 * the rest of the plan. Null until the times are known.
 */
export function useKnownPrayers(user: User): PrayerKnown | null {
  const day = localDay(useNow());
  const config = usePrayerTimesConfig().data ?? null;
  const times = useTodayTimes().data ?? null;
  const calendar = useCalendar().data;
  const summary = useDaySummary(day).data;
  const pending = usePendingLogs(day, summary !== undefined);
  const logs = summary?.dailyPrayers ?? pending;
  return useMemo(() => {
    const coming = prayerTimes(day, { place: placeOf(user), config, times, excused: (d) => excusedOn(calendar, d) !== null });
    if (!coming.length) return null;
    return { times: coming, done: (Object.keys(logsBySlot(logs, day)) as Slot[]).map((slot) => prayerKey(day, slot)) };
  }, [user, day, config, times, calendar, logs]);
}
