import type { PrayerLogItem, PrayerStatus } from '@/components/ui/PrayerLog';
import type { DailyPrayerLog, OtherPrayerLog, OtherPrayerType, PrayerName, PrayerTimesToday, ReferenceRow } from '@/api/worship';
import type { IconName } from '@/components/ui/Icon';
import { fromDay, today as todayOf, type Day } from './dates';

/** The five daily prayers in order. On a Friday the second is Jumu'ah unless Dhuhr was logged. */
export const DAILY_PRAYERS = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const satisfies readonly PrayerName[];

export const PRAYER_LABEL: Record<PrayerName, string> = {
  FAJR: 'Fajr',
  ZUHR: 'Dhuhr',
  JUMMAH: 'Jumu’ah',
  ASR: 'Asr',
  MAGHRIB: 'Maghrib',
  ISHA: 'Isha',
};

/** Status names in the API (decided 15 Dec, flows/04). */
export const STATUS_FOR_NAME: Record<string, PrayerStatus> = {
  PRAYED_ON_TIME: 'prayed',
  PRAYED_LATE: 'later',
  QADA: 'madeUp',
  MISSED: 'missed',
};

const NAME_FOR_STATUS: Partial<Record<PrayerStatus, string>> = {
  prayed: 'PRAYED_ON_TIME',
  later: 'PRAYED_LATE',
  madeUp: 'QADA',
  missed: 'MISSED',
};

/** The prayer-status id for a PrayerLog status, from GET /reference/prayer-statuses. */
export function statusIdFor(status: PrayerStatus, statuses: ReferenceRow[] | undefined): string | undefined {
  const name = NAME_FOR_STATUS[status];
  return name ? statuses?.find((s) => s.name === name)?.id : undefined;
}

export function statusOfLog(log: DailyPrayerLog, statuses: ReferenceRow[] | undefined): PrayerStatus {
  const name = log.prayerStatus?.name ?? statuses?.find((s) => s.id === log.prayerStatusId)?.name;
  return (name && STATUS_FOR_NAME[name]) || 'prayed';
}

/** "05:37" → "5:37", as the screens show times. */
export function shortTime(hhmm: string | null | undefined): string {
  if (!hhmm) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  return m ? `${Number(m[1])}:${m[2]}` : hhmm;
}

const TIME_FIELD: Record<PrayerName, keyof PrayerTimesToday> = {
  FAJR: 'fajr',
  ZUHR: 'zuhr',
  JUMMAH: 'zuhr',
  ASR: 'asr',
  MAGHRIB: 'maghrib',
  ISHA: 'isha',
};

function minutesOf(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export interface SalahRow extends PrayerLogItem {
  prayerName: PrayerName;
  log?: DailyPrayerLog;
}

/**
 * The PrayerLog rows for a day. Times come from today's prayer times (the API
 * has no times for other days; a week apart they differ by a minute or two).
 * A prayer not logged yet is "Upcoming" today until its time, otherwise "Log when ready".
 */
export function salahRows(
  day: Day,
  logs: DailyPrayerLog[],
  statuses: ReferenceRow[] | undefined,
  times: PrayerTimesToday | undefined,
  now: Date = new Date()
): SalahRow[] {
  const isFriday = fromDay(day).getDay() === 5;
  const isToday = day === todayOf(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return DAILY_PRAYERS.map((base) => {
    let prayerName: PrayerName = base;
    let log = logs.find((l) => l.prayerName === base);
    if (base === 'ZUHR') {
      const jummah = logs.find((l) => l.prayerName === 'JUMMAH');
      if (jummah || (isFriday && !log)) {
        prayerName = 'JUMMAH';
        log = jummah;
      }
    }
    const time = times ? String(times[TIME_FIELD[prayerName]] ?? '') : '';
    let status: PrayerStatus;
    if (log) status = statusOfLog(log, statuses);
    else {
      const at = time ? minutesOf(time) : null;
      status = isToday && at !== null && at > nowMinutes ? 'upcoming' : 'open';
    }
    return { prayerName, log, name: PRAYER_LABEL[prayerName], time: shortTime(time), status };
  });
}

// ── Other prayers ─────────────────────────────────────────────────────────────

/** Night prayers take the moon, the rest the arch (OP-Log). */
export function otherPrayerIcon(name: string | undefined): IconName {
  return name && /witr|tahajjud|qiyam|tarawih/i.test(name) ? 'moon' : 'salah';
}

/** "3 rakahs", "1 rakah", or nothing when none were counted. */
export function rakahsText(rakahs: number | null | undefined): string | undefined {
  if (!rakahs) return undefined;
  return `${rakahs} ${rakahs === 1 ? 'rakah' : 'rakahs'}`;
}

/** "Witr logged, 3 rakahs" (OP-Logged), or "Istikhara logged" without a count. */
export function otherPrayerToast(name: string, rakahs: number | null | undefined): string {
  const r = rakahsText(rakahs);
  return r ? `${name} logged, ${r}` : `${name} logged`;
}

/** The types a picker shows: archived ones only when this log already uses one. */
export function pickerTypes<T extends { id: string; archivedAt?: string | null }>(types: T[] | undefined, current?: T): T[] {
  const visible = (types ?? []).filter((t) => !t.archivedAt);
  if (current && !visible.some((t) => t.id === current.id)) visible.push(current);
  return visible;
}

/** "Sunnah, Witr, Duha, Tahajjud, or any prayer you add yourself." from the built-ins. */
export function otherPrayersFooter(types: OtherPrayerType[] | undefined): string {
  const names = (types ?? [])
    .filter((t) => t.isDefault && !t.archivedAt)
    .slice(0, 4)
    .map((t) => t.name);
  return names.length ? `${names.join(', ')}, or any prayer you add yourself.` : 'Any prayer you add yourself.';
}

/** Oldest first, so a new log lands just above "Log another prayer" (the API sends newest first). */
export function inLoggedOrder(logs: OtherPrayerLog[]): OtherPrayerLog[] {
  return [...logs].reverse();
}
