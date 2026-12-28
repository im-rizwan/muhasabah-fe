import { daysFrom, isDay, type Day } from '@/features/rhythm/dates';
import { AGE_MIN } from '@/utils/validators';

/**
 * The time ahead: a life laid out to sixty-three, the age the Prophet ﷺ
 * reached (Bukhari 3536), as boxes: years, months, weeks or days (zoom.ts).
 * Never a forecast: it only gives a day its size, so every word around it says
 * "if". Every age sees its
 * true number; the words and the verse beside it are for that stage of life
 * (stages.ts). Only for a person who turned it on.
 *
 * Sixty-three is counted in lunar years, the years of the Islamic calendar. The Islamic calendar's
 * thirty-year cycle holds 10,631 days (thirty years of twelve months of 29 or
 * 30 days, and 11 leap days), so 63 of its years are 22,325 days, a little
 * over 61 years of the calendar on the wall.
 */
export const AGE = 63;
/** How it is said beside a number, so nobody of 62 by the calendar on the wall reads that they are past it. */
export const AGE_WORDS = `${AGE} lunar years`;
const CYCLE_YEARS = 30;
const CYCLE_DAYS = 10631;
/** Days in this many lunar years. */
export const lunarDays = (years: number) => Math.round((years * CYCLE_DAYS) / CYCLE_YEARS);
export const LIFE_DAYS = lunarDays(AGE);

/** The youngest and oldest a person here can be. The ledger's own check stays at 13, so that what an older version left waiting still goes through. */
export const MIN_AGE = AGE_MIN;
const MAX_AGE = 120;

/** Years old, by the calendar on the wall. */
export function ageOn(birth: Day, today: Day): number {
  return Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - (today.slice(5) < birth.slice(5) ? 1 : 0);
}

export type Stage = 'young' | 'building' | 'middle' | 'near' | 'past';
const BUILDING_FROM = 25;
const MIDDLE_FROM = 40;
/** The last eight lunar years before sixty-three. */
const NEAR_DAYS = lunarDays(8);

export interface Ahead {
  stage: Stage;
  /** Days gone by, today left out. */
  lived: number;
  /** Days to sixty-three with today the first of them; 0 past it. */
  left: number;
  /** Days given beyond sixty-three with today the last of them; 0 before it. */
  beyond: number;
}

/** Where a person is on `today`, in days. */
export function aheadOf(birth: Day, today: Day): Ahead {
  const lived = Math.max(0, daysFrom(birth, today));
  const left = Math.max(0, LIFE_DAYS - lived);
  const age = ageOn(birth, today);
  return {
    stage: left === 0 ? 'past' : left < NEAR_DAYS ? 'near' : age < BUILDING_FROM ? 'young' : age < MIDDLE_FROM ? 'building' : 'middle',
    lived,
    left,
    beyond: left === 0 ? lived - LIFE_DAYS + 1 : 0,
  };
}

/** How many days are drawn: sixty-three years, and any given beyond them. */
export const daysDrawn = ({ lived }: Pick<Ahead, 'lived'>): number => Math.max(LIFE_DAYS, lived + 1);

export interface LifeYear {
  /** 1 for the first year of life. */
  year: number;
  /** Its first day, and how many days it has: 354 or 355. */
  from: number;
  days: number;
}

/** The lunar years of a life, the ones beyond sixty-three with days in them included. */
export function lifeYears(ahead: Pick<Ahead, 'lived'>): LifeYear[] {
  const total = daysDrawn(ahead);
  const years: LifeYear[] = [];
  for (let y = 0; lunarDays(y) < total; y += 1) years.push({ year: y + 1, from: lunarDays(y), days: lunarDays(y + 1) - lunarDays(y) });
  return years;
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
