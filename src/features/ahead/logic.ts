import { addDays, daysFrom, isDay, type Day } from '@/features/rhythm/dates';

/**
 * The time ahead: a life laid out to sixty-three, the age the Prophet ﷺ
 * reached (Bukhari 3536). Never a forecast: it only gives a day its size, so
 * every word around it says "if". Only for a person who turned it on.
 *
 * Sixty-three is counted in lunar years, the years of the Islamic calendar. The Islamic calendar's
 * thirty-year cycle holds 10,631 days (thirty years of twelve months of 29 or
 * 30 days, and 11 leap days), so 63 of its years are 22,325 days, a little
 * over 61 years of the calendar on the wall.
 */
export const AGE = 63;
const CYCLE_YEARS = 30;
const CYCLE_DAYS = 10631;
export const LIFE_DAYS = Math.round((AGE * CYCLE_DAYS) / CYCLE_YEARS);
/** Lunar months in it: one box each. */
export const LIFE_MONTHS = AGE * 12;

export const MIN_AGE = 18;
/** The oldest the API takes. */
const MAX_AGE = 120;
/** With less than this left (five lunar years), or none, there is no count: only today. */
const NEAR_DAYS = 5 * 354;

/** Years old, by the calendar on the wall. */
export function ageOn(birth: Day, today: Day): number {
  return Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - (today.slice(5) < birth.slice(5) ? 1 : 0);
}

/** From this age on, the way in names no number: it would be a small one, or one gone by. */
export const QUIET_FROM_AGE = 55;

export type Ahead = { kind: 'young' } | { kind: 'today' } | { kind: 'ahead'; left: number; lived: number };

/** What there is to show: the days left and the months lived, today alone, or nothing for someone under 18. */
export function aheadOf(birth: Day, today: Day): Ahead {
  if (ageOn(birth, today) < MIN_AGE) return { kind: 'young' };
  const left = daysFrom(today, addDays(birth, LIFE_DAYS));
  if (left < NEAR_DAYS) return { kind: 'today' };
  const lived = Math.floor(((LIFE_DAYS - left) / LIFE_DAYS) * LIFE_MONTHS);
  return { kind: 'ahead', left, lived };
}

export interface BirthForm {
  day: string;
  month: string;
  year: string;
}

export type BirthAnswer = { birth: Day } | { error: string };

/** The date the three boxes hold, or what would make them one. */
export function birthOf(form: BirthForm, today: Day): BirthAnswer {
  const [d, m, y] = [form.day, form.month, form.year].map((v) => v.trim());
  if (!d || !m || !y) return { error: 'Add the day, the month and the year' };
  const birth = `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  if (y.length !== 4 || !isDay(birth)) return { error: 'Check the date: for example 14, 3, 1992' };
  if (birth >= today || ageOn(birth, today) > MAX_AGE) return { error: 'Check the year' };
  return { birth };
}
