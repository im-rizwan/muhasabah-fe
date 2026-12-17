// Copied from feat/worship (src/features/worship) so Growth doesn't depend on an unmerged branch; fold the two together once both are in main.
import { addDays } from 'date-fns';
import { fromDay, toDay, type Day } from './dates';

/**
 * Hijri dates, worked out on the phone (there are none in the API: notes 76
 * and 115). Uses the Umm al-Qura calendar from the platform's Intl where it
 * has one, and otherwise the arithmetic (tabular) Islamic calendar, which can
 * differ from it by a day. Neither follows local moon sighting; a local
 * one-day adjustment is planned for later (note 76).
 */
export interface HijriDate {
  year: number;
  /** 1 to 12 */
  month: number;
  day: number;
}

export const HIJRI_MONTHS = [
  'Muharram',
  'Safar',
  'Rabi al-Awwal',
  'Rabi al-Akhir',
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  'Sha’ban',
  'Ramadan',
  'Shawwal',
  'Dhul Qa’dah',
  'Dhul Hijjah',
] as const;

export function hijriMonthName(month: number): string {
  return HIJRI_MONTHS[(month - 1 + 12) % 12] as string;
}

// ── Tabular calendar (civil epoch, 16 July 622) ────────────────────────────────

function gregorianToJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

const ISLAMIC_EPOCH = 1948440;

function islamicToJdn(y: number, m: number, d: number): number {
  return d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + ISLAMIC_EPOCH - 1;
}

export function tabularHijri(date: Date): HijriDate {
  const jd = gregorianToJdn(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const year = Math.floor((30 * (jd - ISLAMIC_EPOCH) + 10646) / 10631);
  const month = Math.min(12, Math.ceil((jd - (29 + islamicToJdn(year, 1, 1))) / 29.5) + 1);
  const day = jd - islamicToJdn(year, month, 1) + 1;
  return { year, month, day };
}

// ── Platform calendar (Umm al-Qura) ────────────────────────────────────────────

let intlFormat: Intl.DateTimeFormat | null | undefined;

function umalqura(): Intl.DateTimeFormat | null {
  if (intlFormat !== undefined) return intlFormat;
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
    // Some engines ignore the calendar and answer in Gregorian: check a known day (1 Ramadan 1447 = 18 Feb 2026).
    const probe = readParts(f, new Date(2026, 1, 18));
    intlFormat = probe && probe.year === 1447 && probe.month === 9 && probe.day === 1 ? f : null;
  } catch {
    intlFormat = null;
  }
  return intlFormat;
}

function readParts(f: Intl.DateTimeFormat, date: Date): HijriDate | null {
  const parts = f.formatToParts(date);
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const h = { year: num('year'), month: num('month'), day: num('day') };
  return Number.isInteger(h.year) && h.month >= 1 && h.month <= 12 && h.day >= 1 && h.day <= 30 ? h : null;
}

/** Forget the detected calendar (tests). */
export function __resetHijriForTests(): void {
  intlFormat = undefined;
}

export function toHijri(date: Date): HijriDate {
  const f = umalqura();
  return (f && readParts(f, date)) || tabularHijri(date);
}

export function hijriOf(day: Day): HijriDate {
  return toHijri(fromDay(day));
}

/** The Gregorian days of the Hijri month that holds `day`, from its first day up to `day`. */
export function hijriMonthSoFar(day: Day): { startDate: Day; endDate: Day; month: number; year: number } {
  const h = hijriOf(day);
  return { startDate: toDay(addDays(fromDay(day), -(h.day - 1))), endDate: day, month: h.month, year: h.year };
}

/**
 * The Hijri months a Gregorian month spans, for the day picker's caption:
 * "Jumada al-Akhirah to Rajab 1448", or "Rajab 1447 to Sha’ban 1448" across a year.
 */
export function hijriSpan(firstDay: Date, lastDay: Date): string {
  const a = toHijri(firstDay);
  const b = toHijri(lastDay);
  if (a.year === b.year && a.month === b.month) return `${hijriMonthName(a.month)} ${a.year}`;
  if (a.year === b.year) return `${hijriMonthName(a.month)} to ${hijriMonthName(b.month)} ${b.year}`;
  return `${hijriMonthName(a.month)} ${a.year} to ${hijriMonthName(b.month)} ${b.year}`;
}
