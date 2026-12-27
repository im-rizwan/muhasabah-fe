import { useEffect, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import type { PrayerTimesConfig } from '@/api/prayer-times';
import type { PrayerName } from '@/api/types';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { adjustmentsOf, manualTimesOf } from '@/features/prayer-times/mutations';
import { usePrayerTimesConfig, useTodayTimes } from '@/features/prayer-times/queries';
import { FIVE, shiftTime } from '@/features/prayer-times/time';
import { skyTimes } from '@/ledger/world';
import { useAuthStore } from '@/store/auth';
import { makeStyles } from '@/theme';
import { isFriday, localDay, longDay } from './date';
import { DayPrayers, usePendingLogs, useLogsState } from './DayPrayers';
import { usePrayerLogging } from './PrayerSheets';
import { buildDay, fridayPrayer, rowWords } from './prayers';
import { usePrayerStatuses } from '@/features/shared/prayer-statuses';
import { useDailyPrayers } from './queries';

type Times = Record<PrayerName, string>;

/**
 * A past day's five times. The API only gives today's, so: hand-entered times
 * repeat every day; calculated ones are worked out on the device for that
 * date with the same method, Asr and adjustments as today's. Null when neither is possible.
 */
export function timesForDay(
  day: string,
  config: PrayerTimesConfig | undefined,
  location: { latitude: number | null; longitude: number | null; timezone?: string | null } | null | undefined
): Times | null {
  if (!config) return null;
  if (config.calculationMode === 'MANUAL') {
    const manual = manualTimesOf(config);
    return FIVE.every(({ key }) => manual[key]) ? (manual as Times) : null;
  }
  if (!config.apiMethod || location?.latitude == null || location.longitude == null) return null;
  const { latitude, longitude, timezone = null } = location;
  const calculated = skyTimes({ latitude, longitude, timezone }, { apiMethod: config.apiMethod, asrMethod: config.asrMethod }, day);
  const adj = adjustmentsOf(config);
  return Object.fromEntries(FIVE.map(({ key }) => [key, shiftTime(calculated[key], adj[key])])) as Times;
}

export interface SalahDayProps {
  /** YYYY-MM-DD; today or any past day. */
  day: string;
  /** Told when the details or add-a-place sheet opens and once it has gone, so the parent can hold the day meanwhile. */
  onSheetOpenChange?: (open: boolean) => void;
  /** The section's heading; the day itself unless the page already says it. */
  heading?: string;
  /** A quiet control at the end of the heading: the Qibla, on Worship. A day looked back on has none. */
  action?: ReactNode;
}

/**
 * TD-Worship-day's Salah section, for Worship › Salah (module 05) to place
 * under its day strip: the day as a heading and that day's PrayerLog.
 * Editing a past day works exactly as on Today (same circles, details sheet, Add a place sheet, toasts and Undo), with no
 * "late" marker. The other prayers that day are module 05's.
 */
export function SalahDay({ day, onSheetOpenChange, heading, action }: SalahDayProps) {
  const styles = useStyles();
  const user = useAuthStore((s) => s.user);
  const today = localDay();
  const isToday = day === today;
  const logs = useDailyPrayers(day);
  // Logging never waits for the day's logs: until they're known, taps are blind (DayPrayers)
  const state = useLogsState(logs);
  const pendingLogs = usePendingLogs(day, state === 'known');
  const statuses = usePrayerStatuses();
  const config = usePrayerTimesConfig();
  const todayTimes = useTodayTimes(isToday);

  const times = useMemo(
    () => (isToday && todayTimes.data ? todayTimes.data : timesForDay(day, config.data, user)),
    [isToday, todayTimes.data, day, config.data, user]
  );
  const prayers = useMemo(
    () =>
      buildDay({
        day,
        times,
        logs: logs.data ?? pendingLogs,
        friday: isFriday(day) ? fridayPrayer(user?.sex) : null,
        // A past day has nothing upcoming: every prayer not logged is open
        now: isToday ? new Date() : null,
        statusNames: statuses.nameOf,
      }),
    [day, times, logs.data, pendingLogs, isToday, user?.sex, statuses.nameOf]
  );
  const title = longDay(day);
  const logging = usePrayerLogging(day, prayers, isToday ? 'Today' : title, state === 'known');
  const { sheetOpen } = logging;
  useEffect(() => onSheetOpenChange?.(sheetOpen), [sheetOpen, onSheetOpenChange]);

  return (
    <View style={styles.section}>
      <SectionTitle action={action}>{heading ?? title}</SectionTitle>
      <DayPrayers state={state} label={`Salah on ${title}`} prayers={prayers} words={rowWords(prayers, isToday ? new Date() : null, times && 'sunrise' in times ? (times.sunrise as string) : null)} logging={logging} />
      {logging.sheets}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
}));
