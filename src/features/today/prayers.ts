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
  /** Shown: "5:38 AM", or "" when unknown. */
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
    // Far north Isha may begin after midnight: all of its own day it's still to come
    else status = nowMin >= toMinutes(at) && !(slot === 'ISHA' && toMinutes(at) < toMinutes(times?.fajr)) ? 'open' : 'upcoming';
    return { slot, prayerName, label: PRAYER_LABEL[prayerName], arabic: ARABIC[prayerName], at, time: displayTime(at), status, log, ...(midday ? { friday: true as const } : null) };
  });
}

/** Whether Isha of the day before has begun: from midnight on, unless its own time is after that. */
export const nightBegun = (isha: DayPrayer | undefined, fajr: string | null | undefined, now: Date): boolean =>
  !!isha && !(toMinutes(isha.at) < toMinutes(fajr) && nowMinutes(now) < toMinutes(isha.at));

/** Minutes from Fajr, with an Isha after midnight counted on the same day. */
function sinceFajr(fajr: number, t: number): number {
  return t >= fajr ? t - fajr : t + 1440 - fajr;
}

export interface ArcModel {
  prayers: DayArcPrayer[];
  now: number;
  /** "Asr now", or "Asr at 3:42 PM" when nothing waits */
  title: string;
  /** "Log when ready", or "in 1 h 42 min" */
  note: string;
  /** What comes after the prayer that waits: "Fajr tomorrow at 5:12 AM" */
  then?: string;
  /** Said in place of each prayer's state, where the arc isn't the day in the list. */
  ariaLabel?: string;
}

/** "in 1 h 42 min", "in 8 min", "now" on the minute itself. */
export function timeLeft(minutes: number): string {
  if (minutes < 1) return 'now';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `in ${[h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')}`;
}

const atTime = (label: string, at: string | null, tomorrow = false) => `${label}${tomorrow ? ' tomorrow' : ''} at ${displayTime(at)}`;

/** Where each prayer sits on the arc (Fajr at 0, Isha at 1), and how far the day has come. Null without times. */
function spaced(prayers: DayPrayer[]) {
  const mins = prayers.map((p) => toMinutes(p.at));
  if (mins.some((m) => Number.isNaN(m))) return null;
  const fajr = mins[0]!;
  const since = mins.map((m) => sinceFajr(fajr, m));
  const span = since[since.length - 1]! || 1;
  return {
    fajr,
    since,
    span,
    arc: prayers.map((p, i) => ({ name: p.label, at: Math.min(1, since[i]! / span), status: p.status })),
  };
}

export interface ArcInput {
  prayers: DayPrayer[];
  now: Date;
  tomorrowFajr: string | null;
  sunrise: string | null | undefined;
  /** Before Fajr: yesterday's five, for its Isha can still be prayed. Null when there is no yesterday to speak of. */
  yesterday?: DayPrayer[] | null;
  /** Excused days: no prayer is said to be waiting. */
  excused?: boolean;
}

/**
 * The arc's spacing from the real times and the words in it. They lead with
 * the prayer whose time it is, for as long as it isn't logged, with what comes
 * next under it. Otherwise with the next one: "tomorrow" is said when it is
 * tomorrow's. After midnight that is last night's Isha until Fajr, and the arc
 * is still that day's, with the sun at its end. Null without times.
 */
export function buildArc({ prayers, now, tomorrowFajr, sunrise, yesterday = null, excused = false }: ArcInput): ArcModel | null {
  const day = spaced(prayers);
  if (!day) return null;
  const nowMin = nowMinutes(now);
  if (nowMin < day.fajr) {
    const before = yesterday && spaced(yesterday);
    const isha = yesterday?.[yesterday.length - 1];
    const fajr = atTime(prayers[0]!.label, prayers[0]!.at);
    if (before && isha && !excused) {
      const at = toMinutes(isha.at);
      // Far north its time may come only after midnight
      if (at < before.fajr && nowMin < at)
        return { prayers: before.arc, now: Math.min(1, sinceFajr(before.fajr, nowMin) / before.span), ...words(atTime(isha.label, isha.at), timeLeft(at - nowMin)) };
      if (isha.status === 'open') return { prayers: before.arc, now: 1, ...words(`${isha.label}, last night`, NOT_YET, fajr) };
    }
    return { prayers: day.arc, now: 0, title: fajr, note: timeLeft(day.fajr - nowMin) };
  }
  const elapsed = sinceFajr(day.fajr, nowMin);
  const nextAt = day.since.findIndex((s) => s > elapsed);
  const next = prayers[nextAt];
  const at = next ? next.at : (tomorrowFajr ?? prayers[0]!.at);
  const comes = next ? atTime(next.label, at) : atTime(prayers[0]!.label, at, true);
  const place = { prayers: day.arc, now: Math.min(1, elapsed / day.span) };
  const due = excused ? undefined : prayers[rowWords(prayers, now, sunrise).findIndex((w) => w.due)];
  if (due) return { ...place, title: `${due.label} now`, note: NOT_YET, then: comes };
  const left = timeLeft((toMinutes(at) - nowMin + 1440) % 1440);
  // "Fajr tomorrow at 5:12 AM" is too wide for the arc in one line
  return next ? { ...place, title: comes, note: left } : { ...place, title: `${prayers[0]!.label} tomorrow`, note: `At ${displayTime(at)}, ${left}` };
}

/** Under the arc: the prayer it leads with waits to be logged. */
const NOT_YET = 'Not logged yet';
/** The same in the list, where its circle is beside it. */
const LOG_WORDS = 'Log when ready';
const words = (title: string, note: string, then?: string) => ({ title, note, then, ariaLabel: [title, note, then].filter(Boolean).join(', ') });

/** What the row for last night's Isha says, above the new day's five. */
export function lastNightWords(isha: DayPrayer): RowWords {
  const logged = LOGGED_WORD[isha.status] ?? (isha.status === 'missed' ? 'Not prayed' : null);
  return logged ? { due: false, note: `Last night · ${logged}` } : { due: true, note: `Last night · ${LOG_WORDS}` };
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
 * The words under each prayer's name: "Now, until 3:42 PM" for the one whose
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
