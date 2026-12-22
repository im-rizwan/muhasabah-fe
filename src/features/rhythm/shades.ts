import type { PresenceLevel } from '@/components/ui/RhythmCalendar';
import type { InsightArea, RangeInsights } from '@/api/rhythm';
import type { Day } from './dates';

export type InsightDay = RangeInsights['days'][number];
export type DayMap = ReadonlyMap<Day, InsightDay>;

/** The days with something counted, by day. */
export function dayMap(days: readonly InsightDay[]): Map<Day, InsightDay> {
  return new Map(days.map((d) => [d.date, d]));
}

/**
 * The overall shade (flows/15): how many of the nine areas have any entry.
 * 0 none, 1 for 1–2, 2 for 3–4, 3 for 5–6, 4 for 7 or more. Not a score.
 */
export function everythingLevel(areas: number): PresenceLevel {
  if (areas <= 0) return 0;
  if (areas <= 2) return 1;
  if (areas <= 4) return 2;
  if (areas <= 6) return 3;
  return 4;
}

/**
 * Prayer chosen: deeper with how many of the five were logged, the deepest
 * meaning all five (RH-Filter-prayer; RH-Week draws 4 as shade 3 and 5 as 4).
 * A day with only another prayer (Witr, Duha) is a light day.
 */
export function prayerLevel(prayers: number, otherOnly: boolean): PresenceLevel {
  if (prayers >= 5) return 4;
  if (prayers === 4) return 3;
  if (prayers === 3) return 2;
  if (prayers >= 1) return 1;
  return otherOnly ? 1 : 0;
}

/** Any other area chosen: logged or not (drawn as RH-Week draws it). */
export const LOGGED_LEVEL: PresenceLevel = 3;

export interface DayState {
  day: Day;
  /** null for days still ahead and days before the account began: both are drawn outlined. */
  level: PresenceLevel | null;
  kind: 'past' | 'ahead' | 'before';
}

/** The days with something on them (shade above 0), up to today. */
export function daysLogged(states: readonly DayState[]): number {
  return states.filter((s) => s.level !== null && s.level > 0).length;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const daysWord = (n: number) => plural(n, 'day', 'days');

/** RH-Shades' words for each shade. */
export const SHADE_WORDS = ['Nothing logged', 'A light day', 'A steady day', 'A full day', 'A deeply present day'] as const;

/** The areas a day has, and the ones it hasn't, for the day sheet's last line. */
export function missingAreas(entry: InsightDay | undefined, all: readonly InsightArea[]): InsightArea[] {
  return all.filter((a) => !entry?.areas.includes(a));
}

/** "Quran, giving or skills" */
export function orList(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;
}

/** "Fajr, Dhuhr and Asr" */
export function andList(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
