import type { PresenceLevel } from '@/components/ui/RhythmCalendar';
import type { InsightArea, RangeInsights } from '@/api/rhythm';
import { areaInfo, type Filter } from './areas';
import { eachDay, longDay, type Day } from './dates';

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

/** A day's shade under a filter. */
export function levelOf(day: InsightDay | undefined, filter: Filter): PresenceLevel {
  if (!day) return 0;
  if (filter === 'all') return everythingLevel(day.areas.length);
  if (filter === 'prayer') return prayerLevel(day.prayers, day.areas.includes('prayer'));
  return day.areas.includes(filter) ? LOGGED_LEVEL : 0;
}

export interface DayState {
  day: Day;
  /** null for days still ahead and days before the account began: both are drawn outlined. */
  level: PresenceLevel | null;
  kind: 'past' | 'ahead' | 'before';
}

/** Every day of `start` to `end`, shaded under `filter`. */
export function dayStates(start: Day, end: Day, days: DayMap, filter: Filter, today: Day, joinDay: Day | null): DayState[] {
  return eachDay(start, end).map((day) => {
    if (day > today) return { day, level: null, kind: 'ahead' };
    if (joinDay && day < joinDay) return { day, level: null, kind: 'before' };
    return { day, level: levelOf(days.get(day), filter), kind: 'past' };
  });
}

/** The days counted as logged under a filter (shade above 0), up to today. */
export function daysLogged(states: readonly DayState[]): number {
  return states.filter((s) => s.level !== null && s.level > 0).length;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const daysWord = (n: number) => plural(n, 'day', 'days');

/** The calendar's sentence, which counts days logged and never days missed. */
export function calendarSummary(filter: Filter, logged: number): string {
  if (filter === 'all') return `You logged something on ${daysWord(logged)}.`;
  if (filter === 'prayer') return `Prayers logged on ${daysWord(logged)}.`;
  if (filter === 'tasks') return `Tasks done on ${daysWord(logged)}.`;
  const { label } = areaInfo(filter);
  return `${label} logged on ${daysWord(logged)}.`;
}

/** RH-Empty: before anything has been logged. */
export const EMPTY_SUMMARY = 'Your days fill in as you log.';

/** RH-Shades' words for each shade. */
export const SHADE_WORDS = ['Nothing logged', 'A light day', 'A steady day', 'A full day', 'A deeply present day'] as const;

/**
 * A square's whole accessible name: "Thursday 10 December: a full day",
 * "…, prayer: 4 prayers", "…: before you joined", "…: ahead".
 */
export function describeDay(state: DayState, filter: Filter, days: DayMap, today: Day): string {
  const when = longDay(state.day, today);
  if (state.kind === 'ahead') return `${when}: ahead`;
  if (state.kind === 'before') return `${when}: before you joined`;
  const entry = days.get(state.day);
  if (filter === 'all') return `${when}: ${SHADE_WORDS[state.level ?? 0].toLowerCase()}`;
  if (filter === 'prayer') {
    const n = entry?.prayers ?? 0;
    if (n > 0) return `${when}, prayer: ${plural(n, 'prayer', 'prayers')}`;
    return `${when}, prayer: ${entry?.areas.includes('prayer') ? 'another prayer logged' : 'nothing logged'}`;
  }
  const { lower } = areaInfo(filter);
  return `${when}, ${lower}: ${entry?.areas.includes(filter) ? 'logged' : 'nothing logged'}`;
}

/** The week grid's rows (RH-Week): "All", then each area. */
export interface WeekCell {
  day: Day;
  level: PresenceLevel | null;
  label: string;
}

export function weekRow(states: readonly DayState[], filter: Filter, days: DayMap, today: Day): WeekCell[] {
  return states.map((s) => {
    const level = s.kind === 'past' ? levelOf(days.get(s.day), filter) : null;
    return { day: s.day, level, label: weekCellLabel({ ...s, level }, filter, days, today) };
  });
}

/** The week grid's names, as RH-Week writes them: "Sunday 6 December, everything: shade 2 of 4", "…, Quran: logged". */
function weekCellLabel(state: DayState, filter: Filter, days: DayMap, today: Day): string {
  if (state.kind !== 'past') return describeDay(state, filter, days, today);
  if (filter === 'all') return `${longDay(state.day, today)}, everything: ${state.level ? `shade ${state.level} of 4` : 'nothing logged'}`;
  const { label } = areaInfo(filter);
  const when = longDay(state.day, today);
  if (filter === 'prayer') {
    const n = days.get(state.day)?.prayers ?? 0;
    return n > 0 ? `${when}, ${label}: ${plural(n, 'prayer', 'prayers')}` : describeDay(state, filter, days, today);
  }
  return `${when}, ${label}: ${days.get(state.day)?.areas.includes(filter) ? 'logged' : 'nothing logged'}`;
}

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
