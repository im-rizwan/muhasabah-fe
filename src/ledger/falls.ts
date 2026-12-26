import type { Day } from '@/features/shared/dates';
import { dayNumber, islamicDay, type IslamicDay } from './islamic';

/**
 * Which days a plan falls on, in one place: the days of the week, every so many
 * days, or dates in a month. Today, Rhythm, goals and reminders all ask here.
 * (So many times a week is another matter: calendar.ts.)
 */
export interface Falls {
  /** 0 (Sunday) to 6. Every day when one of the two below is there: what an app that doesn't know them goes by. */
  days: readonly number[];
  /** Every so many days, counted from a day. */
  every?: { days: number; from: Day };
  /** Dates in the month. One a month doesn't have falls on its last day. */
  month?: {
    of: 'ISLAMIC' | 'CALENDAR';
    on: readonly number[];
    /** Dates of the year it is left out on, "12/13" for the 13th of Dhul Hijjah. */
    not?: readonly string[];
  };
}
export const MOST_BETWEEN = 90;

interface Facts {
  on: number;
  number: number;
  date: number;
  length: number;
  islamic?: IslamicDay;
}
/** A year of days is asked about for every habit, so each day is worked out once. */
const known = new Map<Day, Facts>();
const MOST_KNOWN = 5000;
function factsOf(day: Day): Facts {
  let facts = known.get(day);
  if (!facts) {
    const number = dayNumber(day);
    const [year, month, date] = day.split('-').map(Number) as [number, number, number];
    facts = { on: (((number + 4) % 7) + 7) % 7, number, date, length: new Date(Date.UTC(year, month, 0)).getUTCDate() };
    if (known.size >= MOST_KNOWN) known.clear();
    known.set(day, facts);
  }
  return facts;
}

export function fallsOn({ days, every, month }: Falls, day: Day): boolean {
  const facts = factsOf(day);
  if (every) return (facts.number - dayNumber(every.from)) % every.days === 0;
  if (!month) return days.includes(facts.on);
  let { date, length } = facts;
  if (month.of === 'ISLAMIC') {
    const islamic = (facts.islamic ??= islamicDay(day));
    if (month.not?.includes(`${islamic.month}/${islamic.day}`)) return false;
    ({ day: date, length } = islamic);
  }
  return month.on.includes(date) || (date === length && month.on.some((d) => d > length));
}

/** The next days it falls on, from a day on. */
export function nextDays(falls: Falls, from: Day, count: number, within = 400): Day[] {
  const found: Day[] = [];
  const start = dayNumber(from);
  for (let i = 0; i < within && found.length < count; i += 1) {
    const day = new Date((start + i) * 86_400_000).toISOString().slice(0, 10);
    if (fallsOn(falls, day)) found.push(day);
  }
  return found;
}
