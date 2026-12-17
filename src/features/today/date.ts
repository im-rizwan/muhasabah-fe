/**
 * Calendar days on the device: logs belong to the person's own day (api note
 * 54: dates are sent as YYYY-MM-DD).
 */

/** "2026-12-14" for the device's local day. */
export function localDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** A YYYY-MM-DD day as a local Date at noon (noon keeps daylight-saving shifts on the same day). */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return localDay(d);
}

/** The day part of an API date ("2026-12-14T00:00:00.000Z" or "2026-12-14"). */
export function dayOf(apiDate: string): string {
  return apiDate.slice(0, 10);
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Monday 14 December", as the overline and past-day headings have it. */
export function longDay(day: string): string {
  const d = parseDay(day);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function isFriday(day: string): boolean {
  return parseDay(day).getDay() === 5;
}

/** "Good morning", "Good afternoon", "Good evening" (evening is PROPOSED: the designs show the first two). */
export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** First word of the display name, as TD-Today greets ("Aisha"). */
export function firstName(displayName: string | null | undefined): string | null {
  const first = (displayName ?? '').trim().split(/\s+/)[0];
  return first ? first : null;
}
