<<<<<<< HEAD
=======
import type { RoutineKind } from '@/api/schemas';
>>>>>>> feat/own-lists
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
<<<<<<< HEAD
    /** Dates of the year it is left out on, "12/13" for the 13th of Dhul Hijjah. */
    not?: readonly string[];
=======
>>>>>>> feat/own-lists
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
<<<<<<< HEAD
    if (month.not?.includes(`${islamic.month}/${islamic.day}`)) return false;
=======
>>>>>>> feat/own-lists
    ({ day: date, length } = islamic);
  }
  return month.on.includes(date) || (date === length && month.on.some((d) => d > length));
}

<<<<<<< HEAD
/** The next days it falls on, from a day on. */
export function nextDays(falls: Falls, from: Day, count: number, within = 400): Day[] {
=======
/**
 * The days no fast is asked for, by month and day: both Eids, and the three
 * days after Eid al-Adha. In many countries the moon is seen a day later than
 * this calendar has it, so each has one day more: 2 Shawwal and 14 Dhul Hijjah.
 */
const NO_FAST = new Set(['10/1', '10/2', '12/10', '12/11', '12/12', '12/13', '12/14']);

/**
 * A fast is never asked for on those days, whichever way its days are set. It
 * counts as a day it wasn't for: never missed, and what is fasted all the same
 * still counts. Every so many days goes on counting underneath, so the days
 * after it are the ones they would have been. While the person's own Ramadan
 * is on (`ramadan`), Shawwal hasn't begun where they are, and they are asked.
 */
export function leftOut(kind: RoutineKind | undefined, day: Day, ramadan = false): boolean {
  if (kind !== 'FASTING') return false;
  const facts = factsOf(day);
  const { month, day: date } = (facts.islamic ??= islamicDay(day));
  return !(ramadan && month === 10) && NO_FAST.has(`${month}/${date}`);
}

/** Whether a habit is asked on a day by the plan it has then. (So many times a week hangs on the rest of the week too: calendar.ts.) */
export const asksOn = (kind: RoutineKind, span: Falls & { excused?: boolean; ramadan?: boolean }, day: Day): boolean => !span.excused && fallsOn(span, day) && !leftOut(kind, day, span.ramadan);

/** The next days it falls on, from a day on. */
export function nextDays(falls: Falls, from: Day, count: number, kind?: RoutineKind, within = 400): Day[] {
>>>>>>> feat/own-lists
  const found: Day[] = [];
  const start = dayNumber(from);
  for (let i = 0; i < within && found.length < count; i += 1) {
    const day = new Date((start + i) * 86_400_000).toISOString().slice(0, 10);
<<<<<<< HEAD
    if (fallsOn(falls, day)) found.push(day);
=======
    if (fallsOn(falls, day) && !leftOut(kind, day)) found.push(day);
>>>>>>> feat/own-lists
  }
  return found;
}
