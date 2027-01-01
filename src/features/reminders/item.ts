import type { PrayerTimesConfig, TodayPrayerTimes } from '@/api/prayer-times';
import type { RoutineItem, RoutineKind, RoutineUnit } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import type { PrayerName } from '@/api/types';
import { fromMinutes, toMinutes } from '@/features/prayer-times/time';
import { shiftDay, type Day } from '@/features/shared/dates';
import type { Slot } from '@/features/today/prayers';
import type { Rank } from './levels';
import type { OwnTap, RemindedThing } from './own';
import type { ReminderSettings } from './settings';
import type { ChannelId } from './words';

/**
 * What a reminder is, and the clock it goes by: what plan.ts, prayer-items.ts
 * and day-items.ts share.
 *
 * Times are minutes since the midnight a day began, and may pass 1440: an Isha
 * after midnight, or a question kept for the morning after, still belongs to
 * its day.
 */

/** Far enough that someone who only ever answers on reminders keeps getting them; each answer plans again. */
export const PLAN_DAYS = 21;
/** What comes on top of the prayers and the evening is planned this far: nobody gets it longer than that without an answer (keptFor). */
export const COMPANY_DAYS = 7;

export const DAY = 1440;
/** Everything of a day has gone from the list by the next morning. */
export const GONE_AT = DAY + 4 * 60;
/** Android may show one this much after its `until` (WINDOW_MS in Reminders.kt), so anything said about a prayer's time stops this long before that time ends. */
export const WINDOW = 10;

// ── What the phone is given ───────────────────────────────────────────────────

/** What an answer means, handed back to the app with the tap. */
export type TapData =
  | { kind: 'prayer'; date: Day; slot: Slot; friday: boolean }
  /** All of these at once: "Did you pray all five today?" */
  | { kind: 'prayers'; date: Day; slots: Slot[] }
  /** Where the prayer just logged was prayed. The tap's `of` is the answer that logged it, its action `at:` and the place's id. */
  | { kind: 'place'; date: Day; slot: Slot; places: Place[] }
  | { kind: 'habits'; date: Day; items: HabitTap[] }
  /** Some of a day's amount, `add:` how much. `rest`: "Enough today" is about all of the day's. */
  | { kind: 'part'; date: Day; item: HabitTap; rest: boolean }
  | { kind: 'own'; date: Day; items: OwnTap[] }
  /** How many reminders come. */
  | { kind: 'level' }
  | { kind: 'none' };

export interface Place {
  id: string;
  name: string;
  isDefault?: boolean;
}

/** Enough to tick a habit without the routine at hand: its size when the reminder was made. */
export interface HabitTap {
  id: string;
  kind: RoutineKind;
  unit: RoutineUnit;
  target: number;
  steps: string[];
  /** Of the target, what was already logged elsewhere. */
  logged: number;
}

export type ActionId = 'prayed' | 'later' | 'madeup' | 'jumuah' | 'dhuhr' | 'all' | 'one' | 'notyet' | 'done' | 'alldone' | 'skip' | 'open' | 'keep' | 'fewer' | `at:${string}` | `add:${number}`;

export interface Said {
  title: string;
  body: string;
  actions: { id: ActionId; title: string }[];
}

/**
 * What is asked next in the same place, after one of the buttons in `on` (any,
 * without it): the first of these that isn't settled, and after that one's
 * answer the next. On an iPhone each comes as a reminder of its own, at once.
 */
export interface Then {
  on?: ActionId[];
  items: Step[];
}

export interface Step extends Said {
  about: string[];
  said?: Partial<Record<ActionId, string>>;
  then?: Then;
  data: TapData;
  /** Minutes it stays, where that is less than what it follows. */
  lasts?: number;
}

export interface PlanItem extends Said {
  id: string;
  /** Those with the same one take each other's place in the list, so that a prayer has one line there. Without it, `id`. */
  tag?: string;
  /** An iPhone holds 64 at most: where all don't fit, these are kept longest. */
  core?: true;
  channel: ChannelId;
  /** The clock on the wall, "2026-12-22T16:27": it holds wherever the phone is. */
  at: string;
  /** Later than this it isn't shown any more. */
  until: string;
  /** When it leaves the list by itself. */
  gone: string;
  /** Days since the person last answered or opened the app for which it comes, both included. */
  away: readonly [number, number];
  /** What it asks about (keyOf…). Once all of it is settled, it doesn't come. */
  about: string[];
  /** Its words once some of it is settled. */
  changed?: Said;
  /** What replaces it for a moment after a press, by button (Android). */
  said?: Partial<Record<ActionId, string>>;
  /** After "Not yet": minutes until the nudge, the latest it may come, and when it leaves: with the time it speaks of. */
  nudge?: Said & { channel: ChannelId; after: number; latest: string; gone: string; said?: Partial<Record<ActionId, string>>; then?: Then };
  then?: Then;
  url: string;
  data: TapData;
}

export interface NativePlan {
  v: 1;
  /** Whose they are: another account's answers are never taken for this one's. */
  owner: string;
  madeAt: number;
  /** Nothing from before this moment is shown: reminders, or the ones just changed, were off then. */
  since: string;
  undo: string;
  hidden: { title: string; body: string };
  channels: readonly { id: string; name: string; description: string; headsUp: boolean }[];
  items: PlanItem[];
  /** What to say after an answer: the first of its day that isn't settled. */
  talk?: { day: Day; about: string[]; body: string }[];
}

export const prayerKey = (date: Day, slot: Slot) => `${date}/${slot}`;
export const habitKey = (date: Day, id: string) => `${date}/habit/${id}`;
/** One of several about a habit on a day, from 0. */
export const nudgeKey = (date: Day, id: string, nth: number) => `${habitKey(date, id)}/nudge/${nth}`;

// ── What it is worked out from ────────────────────────────────────────────────

export interface PlanInput {
  now: Date;
  owner: string;
  settings: ReminderSettings;
  place: { latitude: number | null; longitude: number | null; timezone: string | null };
  config: PrayerTimesConfig | null;
  /** The last times the server gave, for the day they name. */
  times: TodayPrayerTimes | null;
  routine: readonly RoutineItem[];
  /** Things in the person's own lists that are for set days. */
  own?: readonly RemindedThing[];
  /** Today's logs, for how far each habit has come; null when they aren't at hand. */
  today: DaySummary | null;
  /** What is already done (doneOn). */
  done: readonly string[];
  /** Habits left for the day with "Not today" (habitKey), and second askings called off by "Not yet". */
  skipped: readonly string[];
  /** Where they pray, the most usual first; empty until the app has them. */
  places?: readonly Place[];
  /** Days nothing is asked about: excused days, once the app has them. */
  excused?: (day: Day) => boolean;
}

export const TODAY_URL = 'muhasabah:///today';
export const WAY_BACK_URL = 'muhasabah:///way-back';

export type DayTimes = Record<PrayerName, number> & { sunrise: number | null };

/** One day, as everything on it is worked out from. */
export interface DayPlan {
  day: Day;
  input: PlanInput;
  rank: Rank;
  /** Its own times, and the next day's; null when there are none to go by. */
  times: DayTimes | null;
  next: DayTimes | null;
  /** The minutes something already comes at. */
  taken: number[];
}

// ── For whom it comes ─────────────────────────────────────────────────────────

/** All of it comes for the first days without an answer: today, tomorrow and the day after. */
const FULL_DAYS = 2;
/** Then one rank of company goes every so many days, the most first, until only the prayers and the evening are left. */
const DOWN_EVERY = 3;
const lastFull = (rank: Rank) => FULL_DAYS + DOWN_EVERY * rank;

/** Days since someone last answered or opened the app for which something of `kind` comes, where they chose `rank`. */
export const keptFor = (kind: Rank, rank: Rank): readonly [number, number] => [0, FULL_DAYS + DOWN_EVERY * Math.max(0, rank - kind)];
/** The kind word in the evening after that, for a week. */
export const hopeFor = (rank: Rank): readonly [number, number] => [lastFull(rank) + 1, lastFull(rank) + 7];
/** And one goodbye. */
export const goodbyeFor = (rank: Rank): readonly [number, number] => [lastFull(rank) + 8, lastFull(rank) + 8];
/** That a prayer has begun goes on: it asks nothing, and someone may count on it. */
export const ALWAYS: readonly [number, number] = [0, PLAN_DAYS];

// ── The clock ─────────────────────────────────────────────────────────────────

/** "2026-12-22T16:27" for minutes since the midnight `day` began. */
export function wallClock(day: Day, minutes: number): string {
  const m = Math.round(minutes);
  return `${shiftDay(day, Math.floor(m / DAY))}T${fromMinutes(m)}`;
}

// ── Quiet hours ───────────────────────────────────────────────────────────────

export function isQuiet(minutes: number, { from, to }: ReminderSettings['quiet']): boolean {
  const m = ((minutes % DAY) + DAY) % DAY;
  const [a, b] = [toMinutes(from), toMinutes(to)];
  if (a === b) return false;
  return a < b ? m >= a && m < b : m >= a || m < b;
}

/** When the quiet hours that hold `minutes` begin and end, on the same count. */
export function quietAround(minutes: number, { from, to }: ReminderSettings['quiet']): { start: number; end: number } {
  const m = ((minutes % DAY) + DAY) % DAY;
  const base = minutes - m;
  const [a, b] = [toMinutes(from), toMinutes(to)];
  const start = m >= a ? a : a - DAY;
  const end = m < b ? b : b + DAY;
  return { start: base + start, end: base + end };
}

/** A reminder the phone held back (switched off, or asleep) isn't shown once quiet hours have begun. */
export function beforeQuiet(at: number, until: number, { from, to }: ReminderSettings['quiet']): number {
  if (from === to) return until;
  const start = toMinutes(from);
  const next = start + DAY * Math.ceil((at - start + 1) / DAY);
  return Math.max(at, Math.min(until, next - 1));
}

/** The time nearest to `wanted`, in five-minute steps, that is `apart` from everything else and out of quiet hours. */
export function clearAt(wanted: number, taken: readonly number[], quiet: ReminderSettings['quiet'], apart: number): number | null {
  const clear = (m: number) => !isQuiet(m, quiet) && taken.every((a) => Math.abs(a - m) >= apart);
  for (let by = 0; by <= 180; by += 5) {
    if (wanted + by < DAY && clear(wanted + by)) return wanted + by;
    if (clear(wanted - by)) return wanted - by;
  }
  return null;
}
