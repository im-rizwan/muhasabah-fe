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
 * What the question page may know of someone's day: when each prayer is in and
 * which are logged. Read from what the app has at hand, and kept on this phone
 * with the rest of the plan.
 */
export function useKnown(user: User): PrayerKnown | null {
  const day = localDay(useNow());
  const config = usePrayerTimesConfig().data ?? null;
  const times = useTodayTimes().data ?? null;
  const calendar = useCalendar().data;
  const summary = useDaySummary(day).data;
  const pending = usePendingLogs(day, summary !== undefined);
  const logs = summary?.dailyPrayers ?? pending;
  return useMemo(() => {
    const coming = prayerTimes(day, { place: placeOf(user), config, times, excused: (d) => excusedOn(calendar, d) !== null });
    return coming.length ? { times: coming, done: (Object.keys(logsBySlot(logs, day)) as Slot[]).map((slot) => prayerKey(day, slot)) } : null;
  }, [user, day, config, times, calendar, logs]);
}
