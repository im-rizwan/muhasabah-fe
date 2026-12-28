import { displayTime, fromMinutes } from '@/features/prayer-times/time';
import { prayerKey, timesOn, wallClock, type PlanInput } from '@/features/reminders/plan';
import { spansOn } from '@/features/reminders/prayer-items';
import { shiftDay, type Day } from '@/features/shared/dates';
import { isFriday } from '@/features/today/date';
import { PRAYER_LABEL } from '@/features/today/prayers';
import { PRAYER } from './words';

/** A prayer's time, as the pause says it. `from` and `until` are the clock on the wall: they hold wherever the phone is. */
export interface PrayerTime {
  /** "2026-12-27/ASR" */
  key: string;
  from: string;
  until: string;
  title: string;
  body: string;
}

/** For someone who doesn't open the app for a while: the pause goes on knowing for this long. */
export const DAYS_AHEAD = 21;
const DAY = 1440;

export type PrayerBasis = Pick<PlanInput, 'place' | 'config' | 'times' | 'excused'>;

/**
 * When each prayer is in, in the coming days. It says when a time ends only
 * where the app does so elsewhere: not for Isha, and not on a Friday, when each
 * mosque has its own hour. From the middle of the night on nothing is said of
 * Isha any more (scholars differ on when it ends), nor on excused days.
 */
export function prayerTimes(today: Day, basis: PrayerBasis, days = DAYS_AHEAD): PrayerTime[] {
  const all: PrayerTime[] = [];
  // Last night's Isha, too: it may still be in after midnight
  for (let i = -1; i < days; i += 1) {
    const day = shiftDay(today, i);
    if (basis.excused?.(day)) continue;
    const times = timesOn(day, basis);
    const next = timesOn(shiftDay(day, 1), basis);
    if (!times || !next) continue;
    const night = (times.maghrib + DAY + next.fajr) / 2;
    for (const { slot, start, end } of spansOn(times, next.fajr)) {
      const friday = slot === 'ZUHR' && isFriday(day);
      const over = slot === 'ISHA' && night > start ? night : end;
      if (over <= start) continue;
      const ends = slot !== 'ISHA' && !friday;
      all.push({
        key: prayerKey(day, slot),
        from: wallClock(day, start),
        until: wallClock(day, over),
        title: PRAYER.in.replace('{prayer}', PRAYER_LABEL[slot]),
        body: ends ? PRAYER.until.replace('{time}', displayTime(fromMinutes(end))) : friday ? PRAYER.friday : '',
      });
    }
  }
  return all;
}
