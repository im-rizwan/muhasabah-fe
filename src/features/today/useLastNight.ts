import { useMemo } from 'react';
import type { TodayPrayerTimes } from '@/api/prayer-times';
import type { RoutineCalendar } from '@/api/routine';
import { usePrayerTimesConfig } from '@/features/prayer-times/queries';
import { nowMinutes, toMinutes } from '@/features/prayer-times/time';
import { excusedOn } from '@/features/routine/versions';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { useAuthStore } from '@/store/auth';
import { addDays, isFriday } from './date';
import { usePrayerLogging } from './PrayerSheets';
import { buildDay, fridayPrayer, lastNightWords, nightBegun, type DayPrayer, type LoggedStatus } from './prayers';
import { useDailyPrayers } from './queries';
import { timesForDay } from './SalahDay';

const NONE: DayPrayer[] = [];
const ISHA = 4;

/**
 * From midnight to Fajr it's a new day, and last night's Isha can still be
 * prayed: Today leads with it and keeps a row for it above the new day's five.
 * It is logged on the day it belongs to. Not for someone who began today, nor
 * for an excused day.
 */
export function useLastNight(today: string, now: Date, times: TodayPrayerTimes | undefined, accountStart: string | null, calendar: RoutineCalendar | undefined) {
  const day = addDays(today, -1);
  const user = useAuthStore((s) => s.user);
  const on = !!times && nowMinutes(now) < toMinutes(times.fajr) && accountStart !== null && accountStart <= day && !excusedOn(calendar, day);
  const logs = useDailyPrayers(day, on);
  const config = usePrayerTimesConfig(on);
  const statuses = usePrayerStatuses();
  const known = on && logs.data !== undefined;
  const prayers = useMemo(() => {
    if (!known || !times) return null;
    const five = buildDay({
      day,
      times: timesForDay(day, config.data, user) ?? times,
      logs: logs.data ?? [],
      friday: isFriday(day) ? fridayPrayer(user?.sex) : null,
      now: null,
      statusNames: statuses.nameOf,
    });
    const isha = five[ISHA]!;
    return isha.log || nightBegun(isha, times.fajr, now) ? five : [...five.slice(0, ISHA), { ...isha, status: 'upcoming' as const }];
  }, [known, times, day, config.data, user, logs.data, statuses.nameOf, now]);
  const logging = usePrayerLogging(day, prayers ?? NONE, 'Last night', known);
  const isha = prayers?.[ISHA];
  return {
    /** Yesterday's five, or null when there is nothing to say of them. */
    prayers,
    row: isha && isha.status !== 'upcoming' ? { prayer: isha, words: lastNightWords(isha), onMark: () => logging.onMark(ISHA), onRowPress: () => logging.onRowPress(ISHA), answer: (status: LoggedStatus) => logging.answer(ISHA, status) } : null,
    sheets: logging.sheets,
  };
}
