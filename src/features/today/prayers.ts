import type { Sex } from '@/api/schemas';
import type { TodayPrayerTimes } from '@/api/prayer-times';
import type { DailyPrayerLog, DailyPrayerName, PrayerStatusName } from '@/api/tracking-prayers';
import type { PrayerName } from '@/api/types';
import type { DayArcPrayer } from '@/components/ui/DayArc';
import type { PrayerStatus } from '@/components/ui/PrayerLog';
import { displayTime, nowMinutes, toMinutes } from '@/features/prayer-times/time';
import { dayOf } from './date';

/** The five daily slots. Zuhr and Jumu'ah share one (backend: one log per slot per day). */
export type Slot = Exclude<DailyPrayerName, 'JUMMAH'>;

/**
 * Names in Arabic, copied character for character from the design's recipes
 * (TD-Today, TD-Friday: renderVals `arabic`), not typed.
 */
const ARABIC = {
  FAJR: 'الفجر',
  ZUHR: 'الظهر',
  JUMMAH: 'الجمعة',
  ASR: 'العصر',
  MAGHRIB: 'المغرب',
  ISHA: 'العشاء',
} as const satisfies Record<DailyPrayerName, string>;

export const PRAYER_LABEL: Record<DailyPrayerName, string> = {
  FAJR: 'Fajr',
  ZUHR: 'Dhuhr',
  JUMMAH: 'Jumu’ah',
  ASR: 'Asr',
  MAGHRIB: 'Maghrib',
  ISHA: 'Isha',
};

export const SLOTS: { slot: Slot; key: PrayerName }[] = [
  { slot: 'FAJR', key: 'fajr' },
  { slot: 'ZUHR', key: 'zuhr' },
  { slot: 'ASR', key: 'asr' },
  { slot: 'MAGHRIB', key: 'maghrib' },
  { slot: 'ISHA', key: 'isha' },
];

export function slotOf(name: DailyPrayerName): Slot {
  return name === 'JUMMAH' ? 'ZUHR' : name;
}

/** Status words ↔ API (decided 15 Dec): Prayed, Prayed later, Not prayed, Made up. */
export const STATUS_TO_API = {
  prayed: 'PRAYED_ON_TIME',
  later: 'PRAYED_LATE',
  missed: 'MISSED',
  madeUp: 'QADA',
} as const satisfies Partial<Record<PrayerStatus, PrayerStatusName>>;

export type LoggedStatus = keyof typeof STATUS_TO_API;

const API_TO_STATUS: Record<PrayerStatusName, LoggedStatus> = {
  PRAYED_ON_TIME: 'prayed',
  PRAYED_LATE: 'later',
  MISSED: 'missed',
  QADA: 'madeUp',
};

export function isLogged(status: PrayerStatus): status is LoggedStatus {
  return status in STATUS_TO_API;
}

/** The status a log shows. An unknown name (a status added later) reads as Prayed later, never as missed. */
export function statusOfLog(log: DailyPrayerLog, statusNames?: Record<string, PrayerStatusName>): LoggedStatus {
  const name = log.prayerStatus?.name ?? statusNames?.[log.prayerStatusId];
  return (name && API_TO_STATUS[name as PrayerStatusName]) || 'later';
}

export interface DayPrayer {
  slot: Slot;
  /** What a new log for this slot sends: on a Friday, Jumu'ah or Dhuhr (fridayPrayer), else the slot. */
  prayerName: DailyPrayerName;
  label: string;
  arabic: string;
  /** "HH:MM", or null when the times aren't known. */
  at: string | null;
  /** Shown: "5:38", or "" when unknown. */
  time: string;
  status: PrayerStatus;
  log: DailyPrayerLog | null;
  /** Friday's midday prayer: it can be Jumu'ah or Dhuhr. */
  friday?: true;
}

/** What a Friday's midday prayer is taken to be until they say: a woman is asked for Dhuhr, and either can be chosen. */
export const fridayPrayer = (sex: Sex | null | undefined): 'JUMMAH' | 'ZUHR' => (sex === 'FEMALE' ? 'ZUHR' : 'JUMMAH');

export interface BuildDayInput {
  day: string;
  /** The day's times, or null when they aren't known (not set up, offline on first open). */
  times: Pick<TodayPrayerTimes, PrayerName> | null;
  logs: DailyPrayerLog[];
  /** On a Friday, what its midday prayer is until it's logged; null on other days. */
  friday: 'JUMMAH' | 'ZUHR' | null;
  /** The device's time for today; null for a past day, where every unlogged prayer is open. */
  now: Date | null;
  statusNames?: Record<string, PrayerStatusName>;
}

/** The latest log in each slot (the backend allows one; older data may hold two). */
export function logsBySlot(logs: DailyPrayerLog[], day?: string): Partial<Record<Slot, DailyPrayerLog>> {
  const out: Partial<Record<Slot, DailyPrayerLog>> = {};
  for (const log of logs) {
    if (day && dayOf(log.date) !== day) continue;
    out[slotOf(log.prayerName)] = log;
  }
  return out;
}

export function buildDay({ day, times, logs, friday, now, statusNames }: BuildDayInput): DayPrayer[] {
  const bySlot = logsBySlot(logs, day);
  const nowMin = now ? nowMinutes(now) : null;
  return SLOTS.map(({ slot, key }) => {
    const log = bySlot[slot] ?? null;
    const midday = slot === 'ZUHR' && friday !== null;
    const prayerName: DailyPrayerName = midday ? (log?.prayerName ?? friday) : slot;
    const at = times?.[key] ?? null;
    let status: PrayerStatus;
    if (log) status = statusOfLog(log, statusNames);
    else if (nowMin === null || at === null) status = 'open';
    else status = nowMin >= toMinutes(at) ? 'open' : 'upcoming';
    return { slot, prayerName, label: PRAYER_LABEL[prayerName], arabic: ARABIC[prayerName], at, time: displayTime(at), status, log, ...(midday ? { friday: true as const } : null) };
  });
}

/** Minutes from Fajr, with an Isha after midnight counted on the same day. */
function sinceFajr(fajr: number, t: number): number {
  return t >= fajr ? t - fajr : t + 1440 - fajr;
}

export interface ArcModel {
  prayers: DayArcPrayer[];
  now: number;
  /** "Asr at 15:42" */
  title: string;
  /** "in 1 h 42 min" */
  note: string;
}

/** "in 1 h 42 min", "in 8 min", "now" on the minute itself. */
export function timeLeft(minutes: number): string {
  if (minutes < 1) return 'now';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `in ${[h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')}`;
}

/**
 * DayArc spacing from the real times (Fajr at 0, Isha at 1) and the line
 * under "Next": the next prayer whose time hasn't come, tomorrow's Fajr after
 * Isha. Null without times.
 */
export function buildArc(prayers: DayPrayer[], now: Date, tomorrowFajr: string | null): ArcModel | null {
  const mins = prayers.map((p) => toMinutes(p.at));
  if (mins.some((m) => Number.isNaN(m))) return null;
  const fajr = mins[0]!;
  const span = sinceFajr(fajr, mins[mins.length - 1]!) || 1;
  const nowMin = nowMinutes(now);
  const elapsed = nowMin < fajr ? -1 : sinceFajr(fajr, nowMin);
  const arc = prayers.map((p, i) => ({ name: p.label, at: Math.min(1, sinceFajr(fajr, mins[i]!) / span), status: p.status }));
  // Before Fajr, today's; after Isha, tomorrow's; otherwise the next one of the day
  const next = nowMin < fajr ? prayers[0]! : prayers.find((_, i) => sinceFajr(fajr, mins[i]!) > elapsed);
  const at = next ? next.at : (tomorrowFajr ?? prayers[0]!.at);
  const left = (toMinutes(at) - nowMin + 1440) % 1440;
  return {
    prayers: arc,
    now: elapsed < 0 ? 0 : Math.min(1, elapsed / span),
    title: `${next ? next.label : 'Fajr'} at ${displayTime(at)}`,
    note: timeLeft(left),
  };
}

/** The prayer the return banner offers: the latest one whose time has come and isn't logged. */
export function nextOpen(prayers: DayPrayer[]): DayPrayer | null {
  const open = prayers.filter((p) => p.status === 'open');
  return open[open.length - 1] ?? null;
}

export interface RowWords {
  /** Its time is now and it isn't logged: its circle takes the accent. */
  due: boolean;
  /** Said under the name in place of the status's own words. */
  note?: string;
}

const LOGGED_WORD: Partial<Record<PrayerStatus, string>> = { prayed: 'Prayed', later: 'Prayed later', madeUp: 'Made up' };

/**
 * The words under each prayer's name: "Now, until 15:42" for the one whose
 * time it is, "Prayed · Masjid" for one logged with a place. Fajr's time ends
 * at sunrise, so when sunrise isn't known (times typed in by hand) nothing says
 * it's still time. `now` is null for a past day, where nothing is due.
 */
export function rowWords(prayers: DayPrayer[], now: Date | null, sunrise: string | null | undefined): RowWords[] {
  const mins = prayers.map((p) => toMinutes(p.at));
  const timed = now !== null && !mins.some((m) => Number.isNaN(m));
  const fajr = mins[0]!;
  const elapsed = timed && nowMinutes(now) >= fajr ? sinceFajr(fajr, nowMinutes(now)) : -1;
  return prayers.map((p, i) => {
    const logged = LOGGED_WORD[p.status];
    if (logged) {
      const place = p.log?.prayerLocation?.name;
      return { due: false, note: place ? `${logged} · ${place}` : undefined };
    }
    if (p.status !== 'open' || elapsed < 0) return { due: false };
    if (i === 0 && !sunrise) return { due: false };
    const ends = i === 0 ? sunrise! : (prayers[i + 1]?.at ?? null);
    const begun = sinceFajr(fajr, mins[i]!) <= elapsed;
    const over = ends !== null && sinceFajr(fajr, toMinutes(ends)) <= elapsed;
    if (!begun || over) return { due: false };
    return { due: true, note: ends ? `Now, until ${displayTime(ends)}` : 'Now' };
  });
}
