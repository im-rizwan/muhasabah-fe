import { useMemo } from 'react';
import { usePrayerTimesConfig, useTodayTimes } from '@/features/prayer-times/queries';
import { prayerKey } from '@/features/reminders/plan';
import { placeOf } from '@/features/reminders/schedule';
import { useCalendar, useRoutine } from '@/features/routine/queries';
import { useDayForRoutine } from '@/features/routine/useDayForRoutine';
import { excusedOn } from '@/features/routine/versions';
import { usePendingLogs } from '@/features/today/DayPrayers';
import { localDay } from '@/features/today/date';
import { logsBySlot, type Slot } from '@/features/today/prayers';
import { useDaySummary } from '@/features/today/queries';
import { useNow } from '@/features/today/useNow';
import type { useAuthStore } from '@/store/auth';
import { insteadOn } from './instead';
import { nights } from './night';
import type { Known } from './plan';
import { prayerTimes } from './prayers';
import { usePauseSettings } from './settings';

type User = NonNullable<ReturnType<typeof useAuthStore.getState>['user']>;

/**
 * What the pause may know of someone's day: when each prayer is in and which
 * are logged, when the night is, and what of their routine is still open. Read
 * from what the app has at hand, and kept on this phone with the rest of the
 * plan. The routine only for someone who wants a thing of it offered.
 */
export function useKnown(user: User): Known {
  const day = localDay(useNow());
  const config = usePrayerTimesConfig().data ?? null;
  const times = useTodayTimes().data ?? null;
  const calendar = useCalendar().data;
  const summary = useDaySummary(day).data;
  const pending = usePendingLogs(day, summary !== undefined);
  const logs = summary?.dailyPrayers ?? pending;
  const wantsInstead = usePauseSettings((s) => s.settings.instead);
  const routine = useRoutine().data;
  const routineDay = useDayForRoutine(day, summary);
  const prayers = useMemo(() => {
    const coming = prayerTimes(day, { place: placeOf(user), config, times, excused: (d) => excusedOn(calendar, d) !== null });
    return coming.length ? { times: coming, done: (Object.keys(logsBySlot(logs, day)) as Slot[]).map((slot) => prayerKey(day, slot)) } : null;
  }, [user, day, config, times, calendar, logs]);
  const dark = useMemo(() => nights(day, { place: placeOf(user), config, times }), [user, day, config, times]);
  const instead = useMemo(() => (wantsInstead ? insteadOn(routine, day, routineDay) : {}), [wantsInstead, routine, day, routineDay]);
  return useMemo(() => ({ prayers, nights: dark, instead }), [prayers, dark, instead]);
}
