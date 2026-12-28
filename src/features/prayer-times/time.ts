import type { PrayerName } from '@/api/types';

/** "HH:MM" → minutes since midnight; NaN for anything else. */
export function toMinutes(hhmm: string | null | undefined): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

/** Minutes since midnight → "HH:MM", wrapping around the day. */
export function fromMinutes(minutes: number): string {
  const t = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** Five times stand side by side on a card: large text grows them as far as "12:33" and "Maghrib" still fit in one line. */
export const COLUMN_MAX_SCALE = 1.2;

/** "17:12" → "5:12" and "PM", for places too narrow for both on a line. */
export function timeParts(hhmm: string | null | undefined): { time: string; half: 'AM' | 'PM' } | null {
  const n = toMinutes(hhmm);
  if (Number.isNaN(n)) return null;
  const hour = Math.floor(n / 60);
  return { time: `${hour % 12 || 12}:${String(n % 60).padStart(2, '0')}`, half: hour < 12 ? 'AM' : 'PM' };
}

/**
 * "17:12" → "5:12 PM": how every time in the app is shown and spoken, on
 * screens and in reminders. The two never part at the end of a line.
 */
export function displayTime(hhmm: string | null | undefined): string {
  const parts = timeParts(hhmm);
  return parts ? `${parts.time}\u00a0${parts.half}` : '';
}

/** Moves a time by whole minutes. */
export function shiftTime(hhmm: string, minutes: number): string {
  return fromMinutes(toMinutes(hhmm) + minutes);
}

/** "+2", "−5" (true minus), "" for none: the adjustment under a time on PT-Settings. */
export function adjustmentLabel(minutes: number): string {
  if (!minutes) return '';
  return minutes > 0 ? `+${minutes}` : `−${Math.abs(minutes)}`;
}

/** The five prayers in order, worded as the screens word them (the API calls Dhuhr "zuhr"). */
export const FIVE: { key: PrayerName; label: string }[] = [
  { key: 'fajr', label: 'Fajr' },
  { key: 'zuhr', label: 'Dhuhr' },
  { key: 'asr', label: 'Asr' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isha' },
];

/** The device's clock now, as minutes since midnight. */
export function nowMinutes(date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** "6:02 AM" from an ISO time, in the device's time zone. */
export function clockOf(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return displayTime(fromMinutes(nowMinutes(d)));
}
