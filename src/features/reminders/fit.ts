import type { RoutineKind, RoutinePart, RoutineUnit } from '@/api/routine';
import { fromMinutes, toMinutes } from '@/features/prayer-times/time';
import type { Slot } from '@/features/today/prayers';
import { levelOf, rankOf, type LevelId } from './levels';
import type { ReminderSettings } from './settings';

/**
 * How one habit is reminded of. A glass of water needs a nudge now and then,
 * a tablet its hour, the morning adhkar their prayer, and a fast the evening
 * before. One without any of these is asked about with the rest of the
 * routine, as often as the person's level says (day-items.ts).
 */
export type HabitReminder =
  /** Now and then between two times, until the day's amount is reached. `n`: how often; without it, what the level gives. */
  | { way: 'SPREAD'; n?: number; from?: string; to?: string }
  /** At these times. With several, each is for its share of the day's amount. */
  | { way: 'TIMES'; at: string[] }
  /** A little after the question about each of these prayers. */
  | { way: 'PRAYER'; after: Slot[] }
  /** The evening before, for a fast. */
  | { way: 'EVE' }
  | { way: 'OFF' };
/** null: with the rest of the routine. */
export type Way = HabitReminder['way'] | null;

/** What has to be known of a habit to suggest something: its sheet and the routine both have it. */
export interface Habit {
  kind: RoutineKind;
  unit: RoutineUnit;
  target: number;
  name: string;
  word?: string;
  part?: RoutinePart;
}

// ── What a name tells ─────────────────────────────────────────────────────────

const MEDICINE = /\b(medicines?|medications?|meds|pills?|tablets?|capsules?|vitamins?|supplements?|insulin|antibiotics?|inhaler|eye drops)\b/i;
const DRINK = /\b(water|glass(es)?|cups?|bottles?|lit(re|er)s?|ml|ounces?|oz)\b/i;
/** Counted food is kept as a habit of their own (routine/draft.ts), so its kind doesn't always say so. */
const FOOD = /\b(eat(ing)?|drink(ing)?|foods?|fruits?|vegetables?|veg(gies)?|meals?|snacks?|breakfast|lunch|salads?|soups?|nuts|protein|calories|servings?|portions?|coffee|tea|juice|milk|smoothies?)\b/i;
const LITRES = /^(l|lit(re|er)s?)$/i;
const AVOIDS = /^(no|not|never|avoid(ing)?|quit(ting)?|stop(ping)?|don[’']?t|without|less|stay(ing)? (away|off|clear)|giv(e|ing) up|cut(ting)? (out|down)|limit(ing)?)\b/i;

/** Something to stay away from ("No sugar"): only the end of the day can tell, so nothing asks about it before. */
export const isToAvoid = ({ name, unit, target }: Pick<Habit, 'name' | 'unit' | 'target'>): boolean => unit === 'TIMES' && target === 1 && AVOIDS.test(name.trim());
export const isDrink = ({ name, word }: Pick<Habit, 'name' | 'word'>): boolean => DRINK.test(word ?? '') || DRINK.test(name);
/** Eaten or drunk: on a day of fasting it waits for Maghrib. */
export const isFood = (h: Pick<Habit, 'kind' | 'name' | 'word'>): boolean => h.kind === 'FOOD' || isDrink(h) || FOOD.test(h.word ?? '') || FOOD.test(h.name);

/** In a glass of the usual size. */
const GLASSES_IN_A_LITRE = 4;
/** "4 liters" is hard to log a glass at a time, since amounts are whole: the same in glasses. */
export const inGlasses = ({ unit, word, target }: Pick<Habit, 'unit' | 'word' | 'target'>): { word: string; target: number } | null =>
  unit === 'COUNT' && LITRES.test(word?.trim() ?? '') && target <= 10 ? { word: 'glasses', target: target * GLASSES_IN_A_LITRE } : null;

// ── What suits it ─────────────────────────────────────────────────────────────

const BUILT_UP: readonly RoutineUnit[] = ['COUNT', 'WALKED', 'PAGES', 'VERSES', 'MINUTES', 'REPS', 'KM', 'LAPS'];
/** Its amount can be reached a little at a time. */
export const canSpread = ({ kind, unit, target }: Pick<Habit, 'kind' | 'unit' | 'target'>): boolean => target > 1 && kind !== 'SLEEP' && BUILT_UP.includes(unit);

/** The ways offered for it, the suggested one first. Few on purpose. */
export function waysFor(habit: Habit, quiet: ReminderSettings['quiet']): Way[] {
  const first = suggest(habit, quiet)?.way ?? null;
  const all: Way[] = habit.kind === 'FASTING' ? ['EVE', null, 'OFF'] : habit.kind === 'SLEEP' ? ['TIMES', null, 'OFF'] : [...(canSpread(habit) ? (['SPREAD'] as const) : []), 'TIMES', 'PRAYER', null, 'OFF'];
  return [first, ...all.filter((w) => w !== first)];
}

export const MOST_TIMES = 6;
/** Where the times start, by how many there are. */
const FIRST: Record<number, string[]> = {
  1: ['08:00'],
  2: ['08:00', '20:00'],
  3: ['08:00', '14:00', '20:00'],
  4: ['08:00', '12:00', '16:00', '20:00'],
  5: ['08:00', '11:00', '14:00', '17:00', '20:00'],
  6: ['08:00', '10:30', '13:00', '15:30', '18:00', '20:30'],
};
export const firstTimes = (n: number): string[] => [...FIRST[Math.min(MOST_TIMES, Math.max(1, n))]!];
const MORNING_PRAYER = '09:30';
const MORNING = '09:00';
const USUAL_TIME = '18:00';
/** Before quiet hours, for a night's sleep. */
const WIND_DOWN = 30;

/** What a new habit starts with; null is with the rest of the routine. */
export function suggest(habit: Habit, quiet: ReminderSettings['quiet']): HabitReminder | null {
  const { kind, unit, target, name, part } = habit;
  if (kind === 'PRAYERS' || isToAvoid(habit)) return null;
  if (MEDICINE.test(name) || MEDICINE.test(habit.word ?? '')) return { way: 'TIMES', at: firstTimes(unit === 'COUNT' ? target : 1) };
  if (canSpread(habit) && (unit === 'WALKED' || (unit === 'COUNT' && isFood(habit)))) return { way: 'SPREAD' };
  if (kind === 'FASTING') return { way: 'EVE' };
  if (kind === 'SLEEP') return { way: 'TIMES', at: [fromMinutes((toMinutes(quiet.from === quiet.to ? '22:30' : quiet.from) + 1440 - WIND_DOWN) % 1440)] };
  if (kind === 'CARE') return { way: 'TIMES', at: [MORNING] };
  if (kind === 'DHIKR' && part === 'MORNING') return { way: 'PRAYER', after: ['FAJR'] };
  if (kind === 'DHIKR' && part === 'EVENING') return { way: 'PRAYER', after: ['ASR'] };
  if (kind === 'OTHER_PRAYER' && part === 'MORNING') return { way: 'TIMES', at: [MORNING_PRAYER] };
  if (kind === 'OTHER_PRAYER' && part === 'EVENING') return { way: 'PRAYER', after: ['ISHA'] };
  return null;
}

/** One of the ways, as it starts when it is chosen by hand. */
export function startOf(way: Way, habit: Habit, quiet: ReminderSettings['quiet']): HabitReminder | null {
  const suggested = suggest(habit, quiet);
  if (suggested?.way === way) return suggested;
  if (way === 'SPREAD' || way === 'EVE' || way === 'OFF') return { way };
  if (way === 'TIMES') return { way, at: [USUAL_TIME] };
  return way === 'PRAYER' ? { way, after: [habit.part === 'MORNING' ? 'FAJR' : habit.part === 'EVENING' ? 'MAGHRIB' : 'ZUHR'] } : null;
}

// ── How often ─────────────────────────────────────────────────────────────────

/** Through the day, by the level someone chose for all of their reminders. */
const BY_LEVEL: Record<LevelId, number> = { one: 2, few: 3, steady: 4, close: 5, always: 6 };
const BY_RANK = [4, 5, 6] as const;
export const MOST_SPREAD = 8;
/** All that come by themselves through a day, however many habits have them. Never fewer than two each. */
const MOST_TOGETHER = 12;

export function usualSpread(settings: ReminderSettings, habits = 1): number {
  const level = levelOf(settings);
  return Math.max(2, Math.min(level ? BY_LEVEL[level] : BY_RANK[rankOf(settings)], Math.floor(MOST_TOGETHER / Math.max(1, habits))));
}

/** How many a day it has. `habits`: how many come through the day by the level's number. */
export function timesADay(reminder: HabitReminder, target: number, settings: ReminderSettings, habits = 1): number {
  switch (reminder.way) {
    case 'SPREAD':
      return Math.max(1, Math.min(target, reminder.n ?? usualSpread(settings, habits), MOST_SPREAD));
    case 'TIMES':
      return Math.min(MOST_TIMES, reminder.at.length);
    case 'PRAYER':
      return reminder.after.length;
    default:
      return 0;
  }
}

/** What the day's amount should be by the nth of them, from 0. */
export const shareBy = (nth: number, of: number, target: number): number => Math.ceil((target * (nth + 1)) / of);

const NOON = 12 * 60;
const AFTER_QUIET = 90;
const BEFORE_QUIET = 120;
const LATEST = 23 * 60;
/** Between when it nudges: the person's own times, or a while after quiet hours end until a while before they begin (nobody wants to drink much just before bed). */
export function windowOf(reminder: Extract<HabitReminder, { way: 'SPREAD' }>, { from, to }: ReminderSettings['quiet']): { from: number; to: number } {
  const none = from === to;
  const [ends, begins] = none ? [7 * 60, 22 * 60 + 30] : [toMinutes(to), toMinutes(from)];
  const night = begins < NOON ? begins + 1440 : begins;
  const start = reminder.from ? toMinutes(reminder.from) : ends + AFTER_QUIET;
  const stop = reminder.to ? toMinutes(reminder.to) : Math.min(LATEST, night - BEFORE_QUIET);
  return { from: start, to: Math.max(start, stop) };
}
/** So many moments, evenly between two times. */
export const evenly = (from: number, to: number, n: number): number[] => (n === 1 ? [Math.round((from + to) / 10) * 5] : Array.from({ length: n }, (_, i) => Math.round((from + ((to - from) * i) / (n - 1)) / 5) * 5));

// ── What is kept ──────────────────────────────────────────────────────────────

const WAYS: readonly string[] = ['SPREAD', 'TIMES', 'PRAYER', 'EVE', 'OFF'];
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const SLOTS: readonly string[] = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'];

/** One as it was kept, by any version: a time alone from before there were ways, and nothing for a way only a newer app knows. */
export function reminderFrom(kept: unknown): HabitReminder | null {
  if (isTime(kept)) return { way: 'TIMES', at: [kept] };
  if (!kept || typeof kept !== 'object' || !WAYS.includes((kept as { way?: string }).way ?? '')) return null;
  const { way, n, from, to, at, after } = kept as { way: HabitReminder['way']; n?: unknown; from?: unknown; to?: unknown; at?: unknown; after?: unknown };
  if (way === 'SPREAD') return { way, ...(Number.isInteger(n) && (n as number) > 0 ? { n: n as number } : null), ...(isTime(from) ? { from } : null), ...(isTime(to) ? { to } : null) };
  if (way === 'TIMES') return Array.isArray(at) && at.some(isTime) ? { way, at: at.filter(isTime).slice(0, MOST_TIMES) } : null;
  if (way === 'PRAYER') return Array.isArray(after) && after.some((s) => SLOTS.includes(s)) ? { way, after: SLOTS.filter((s) => after.includes(s)) as Slot[] } : null;
  return { way };
}
