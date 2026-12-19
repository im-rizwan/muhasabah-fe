/**
 * Calendar days for Rhythm, as plain "YYYY-MM-DD" strings in the person's own
 * calendar (logs are stored at midnight UTC of their day, api note 54).
 *
 * All arithmetic runs on UTC dates built from the day's parts, so it never
 * meets a daylight-saving change, a time zone or the device's clock: a day is
 * a day. "Today" and the account's first day are the only places a clock is
 * read, in the profile's time zone (falling back to the device's).
 */

export type Day = string;

const MS_DAY = 86_400_000;

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function parts(day: Day): [number, number, number] {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

function utc(day: Day): number {
  const [y, m, d] = parts(day);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10);
}

/** A valid calendar day ("2026-02-30" is not). */
export function isDay(value: unknown): value is Day {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromUtc(utc(value)) === value;
}

export function addDays(day: Day, n: number): Day {
  return fromUtc(utc(day) + n * MS_DAY);
}

/** Days from `a` to `b` (positive when b is later). */
export function daysFrom(a: Day, b: Day): number {
  return Math.round((utc(b) - utc(a)) / MS_DAY);
}

/** The number of days from start to end, both counted. */
export function rangeLength(start: Day, end: Day): number {
  return daysFrom(start, end) + 1;
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(day: Day): number {
  return new Date(utc(day)).getUTCDay();
}

/** The Sunday a week starts on (Rhythm weeks run Sunday to Saturday, flows/15). */
export function weekStart(day: Day): Day {
  return addDays(day, -weekday(day));
}

export function monthStart(day: Day): Day {
  const [y, m] = parts(day);
  return `${y}-${String(m).padStart(2, '0')}-01`;
}

export function monthEnd(day: Day): Day {
  const [y, m] = parts(day);
  return fromUtc(Date.UTC(y, m, 0));
}

/** The same day `n` months on, clamped to the month's last day (31 March − 1 month = 28 or 29 February). */
export function addMonths(day: Day, n: number): Day {
  const [y, m, d] = parts(day);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}

export function yearOf(day: Day): number {
  return parts(day)[0];
}

export function monthIndex(day: Day): number {
  return parts(day)[1] - 1;
}

export function dateOf(day: Day): number {
  return parts(day)[2];
}

/** Every day from start to end, both included (none when end is before start). */
export function eachDay(start: Day, end: Day): Day[] {
  const out: Day[] = [];
  for (let ms = utc(start), last = utc(end); ms <= last; ms += MS_DAY) out.push(fromUtc(ms));
  return out;
}

export const minDay = (a: Day, b: Day): Day => (a < b ? a : b);
export const maxDay = (a: Day, b: Day): Day => (a > b ? a : b);

/** The device's own calendar day. */
function deviceDay(date: Date): Day {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * The calendar day an instant falls on in `timeZone` (an IANA name, the
 * profile's), or on the device's clock when there is none or the platform
 * doesn't know it.
 */
export function dayIn(instant: Date, timeZone?: string | null): Day {
  if (timeZone) {
    try {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
      const got = Object.fromEntries(f.formatToParts(instant).map((p) => [p.type, p.value]));
      const day = `${got.year}-${got.month}-${got.day}`;
      if (isDay(day)) return day;
    } catch {
      // An unknown zone: fall back to the device's day
    }
  }
  return deviceDay(instant);
}

// ── Words ──────────────────────────────────────────────────────────────────

/** "December 2026" */
export function monthTitle(day: Day): string {
  return `${MONTHS[monthIndex(day)]} ${yearOf(day)}`;
}

/** "December" */
export function monthName(day: Day): string {
  return MONTHS[monthIndex(day)]!;
}

/** "Thursday 10 December", with the year when it isn't this year's. */
export function longDay(day: Day, today: Day): string {
  const base = `${WEEKDAYS[weekday(day)]} ${dateOf(day)} ${MONTHS[monthIndex(day)]}`;
  return yearOf(day) === yearOf(today) ? base : `${base} ${yearOf(day)}`;
}

/**
 * A range in words, as the designs write them: "6 to 12 December",
 * "29 November to 5 December", "15 September to 14 December", with years
 * when the range isn't all in this year ("28 December 2025 to 3 January 2026").
 * `short` uses three-letter months: "1 to 5 Dec", "18 Feb to 19 Mar".
 */
export function rangeWords(start: Day, end: Day, today: Day, short = false): string {
  const month = (day: Day) => (short ? MONTHS[monthIndex(day)]!.slice(0, 3) : MONTHS[monthIndex(day)]!);
  const withYear = yearOf(start) !== yearOf(today) || yearOf(end) !== yearOf(today);
  if (start === end) return `${dateOf(start)} ${month(start)}${withYear ? ` ${yearOf(start)}` : ''}`;
  const sameYear = yearOf(start) === yearOf(end);
  const tail = `${dateOf(end)} ${month(end)}${withYear ? ` ${yearOf(end)}` : ''}`;
  if (sameYear && monthIndex(start) === monthIndex(end)) return `${dateOf(start)} to ${tail}`;
  const head = `${dateOf(start)} ${month(start)}${withYear && !sameYear ? ` ${yearOf(start)}` : ''}`;
  return `${head} to ${tail}`;
}

/** "Sun" … "Sat" and the date, for the week grid's column heads. */
export function weekdayShort(day: Day): string {
  return WEEKDAYS[weekday(day)]!.slice(0, 3);
}
