import { timesOn, wallClock } from '@/features/reminders/plan';
import { spansOn } from '@/features/reminders/prayer-items';
import { shiftDay, type Day } from '@/features/shared/dates';
import { DAYS_AHEAD, type PrayerBasis } from './prayers';

export interface Hours {
  /** The clock on the wall, "2026-12-27T19:20". */
  spans: { from: string; until: string }[];
  /** For the nights that aren't known: the clock, "22:00". */
  otherwise: { from: string; until: string };
}

export const NIGHT = { from: '22:00', until: '06:00' } as const;

/** From Isha to Fajr, in the coming nights. */
export function nights(today: Day, basis: Omit<PrayerBasis, 'excused'>, days = DAYS_AHEAD): Hours['spans'] {
  const all: Hours['spans'] = [];
  for (let i = -1; i < days; i += 1) {
    const day = shiftDay(today, i);
    const times = timesOn(day, basis);
    const next = timesOn(shiftDay(day, 1), basis);
    const isha = times && next && spansOn(times, next.fajr).find((s) => s.slot === 'ISHA');
    if (isha && isha.end > isha.start) all.push({ from: wallClock(day, isha.start), until: wallClock(day, isha.end) });
  }
  return all;
}
