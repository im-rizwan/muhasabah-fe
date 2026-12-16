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

/** "05:38" → "5:38": 24-hour with no leading zero, as the screens show times. */
export function displayTime(hhmm: string | null | undefined): string {
  const n = toMinutes(hhmm);
  if (Number.isNaN(n)) return '';
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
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

/** "6:02" from an ISO time, in the device's time zone. */
export function clockOf(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
