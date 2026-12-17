import { addDays, addMonths, endOfMonth, format, isSameDay, parseISO, startOfMonth, startOfWeek, subYears } from 'date-fns';
import { hijriFor, hijriMonthName } from '@/features/shared/hijri';

/** A day as the API takes it: YYYY-MM-DD, in the person's own calendar. */
export type Day = string;

export function toDay(date: Date): Day {
  return format(date, 'yyyy-MM-dd');
}

/** Local midnight of a YYYY-MM-DD day. */
export function fromDay(day: Day): Date {
  return parseISO(day);
}

export function today(now: Date = new Date()): Day {
  return toDay(now);
}

export function shiftDay(day: Day, days: number): Day {
  return toDay(addDays(fromDay(day), days));
}

/**
 * The oldest day a log can have. The API refuses dates more than a year back,
 * counted on the server's clock in UTC, so the picker stops one day short of a
 * year to stay inside it in every time zone.
 */
export function oldestLogDay(now: Date = new Date()): Day {
  return toDay(addDays(subYears(startOfDayLocal(now), 1), 1));
}

/** Days ahead open when they come: today is the newest day a log can have. */
export function newestLogDay(now: Date = new Date()): Day {
  return today(now);
}

export function canLogOn(day: Day, now: Date = new Date()): boolean {
  return day >= oldestLogDay(now) && day <= newestLogDay(now);
}

function startOfDayLocal(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "Saturday 12 December" */
export function longDay(day: Day): string {
  return format(fromDay(day), 'EEEE d MMMM');
}

/** "Today", or "Sunday 13 December" (QR-Home's day headings). */
export function dayHeading(day: Day, now: Date = new Date()): string {
  return day === today(now) ? 'Today' : longDay(day);
}

/** "Today, Monday 14 December" or "Thursday 10 December" (FC-Fasts rows, the Day field). */
export function dayWithToday(day: Day, now: Date = new Date()): string {
  return day === today(now) ? `Today, ${longDay(day)}` : longDay(day);
}

/** The Day field of a short form: "Today", "Yesterday", or the date. */
export function shortDayValue(day: Day, now: Date = new Date()): string {
  if (day === today(now)) return 'Today';
  if (day === shiftDay(today(now), -1)) return 'Yesterday';
  return longDay(day);
}

/** The last seven days, oldest first, today last, for the DayStrip. */
export function lastSevenDays(now: Date = new Date()): { value: Day; weekday: string; date: string; label: string; today: boolean }[] {
  const end = startOfDayLocal(now);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(end, i - 6);
    const isToday = isSameDay(d, end);
    return {
      value: toDay(d),
      weekday: format(d, 'EEE'),
      date: format(d, 'd'),
      label: `${format(d, 'EEE d MMMM')}${isToday ? ', today' : ''}`,
      today: isToday,
    };
  });
}

/** A calendar month as "2026-12". */
export type Month = string;

export function monthOf(day: Day): Month {
  return day.slice(0, 7);
}

export function shiftMonth(month: Month, months: number): Month {
  return format(addMonths(parseISO(`${month}-01`), months), 'yyyy-MM');
}

/** First and last day of a month, the last capped at today. */
export function monthRange(month: Month, now: Date = new Date()): { startDate: Day; endDate: Day } {
  const first = startOfMonth(parseISO(`${month}-01`));
  const last = toDay(endOfMonth(first));
  const t = today(now);
  return { startDate: toDay(first), endDate: last > t ? t : last };
}

/** "December" */
export function monthName(month: Month): string {
  return format(parseISO(`${month}-01`), 'MMMM');
}

/** January 1 to today. */
export function yearToDate(now: Date = new Date()): { startDate: Day; endDate: Day } {
  return { startDate: `${now.getFullYear()}-01-01`, endDate: today(now) };
}

/** Monday of the week that holds `day`. */
export function weekStart(day: Day): Day {
  return toDay(startOfWeek(fromDay(day), { weekStartsOn: 1 }));
}

/** Months a list can reach back to: logs exist for the past year at most. */
export function oldestMonth(now: Date = new Date()): Month {
  return monthOf(oldestLogDay(now));
}

/** The months a history shows, newest first, from the current one back. */
export function shownMonths(count: number, now: Date = new Date()): Month[] {
  const current = monthOf(today(now));
  return Array.from({ length: count }, (_, i) => shiftMonth(current, -i));
}

// ── Hijri months (the calendar itself: src/features/shared/hijri.ts, as Today's overline uses it) ──

/** The Gregorian days of the Hijri month that holds `day`, from its first day up to `day`. */
export function hijriMonthSoFar(day: Day): { startDate: Day; endDate: Day; month: number; year: number } {
  const h = hijriFor(day);
  return { startDate: shiftDay(day, -(h.day - 1)), endDate: day, month: h.month, year: h.year };
}

/**
 * The Hijri months a Gregorian month spans, for the day picker's caption:
 * "Jumada al-Akhirah to Rajab 1448", or "Dhul Hijjah 1447 to Muharram 1448" across a year.
 */
export function hijriSpan(firstDay: Date, lastDay: Date): string {
  const a = hijriFor(toDay(firstDay));
  const b = hijriFor(toDay(lastDay));
  if (a.year === b.year && a.month === b.month) return `${hijriMonthName(a.month)} ${a.year}`;
  if (a.year === b.year) return `${hijriMonthName(a.month)} to ${hijriMonthName(b.month)} ${b.year}`;
  return `${hijriMonthName(a.month)} ${a.year} to ${hijriMonthName(b.month)} ${b.year}`;
}
