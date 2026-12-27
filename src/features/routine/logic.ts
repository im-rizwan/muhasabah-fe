import type { FivePrayer, Goal, RoutineItem, RoutineKind, RoutinePart, RoutineSpan, RoutineUnit } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import type { IconName } from '@/components/ui/Icon';
import { fromDay, shiftDay, type Day } from '@/features/shared/dates';
<<<<<<< HEAD
import { fallsOn, nextDays } from '@/ledger/falls';
=======
import { fallsOn, leftOut, nextDays } from '@/ledger/falls';
>>>>>>> feat/own-lists
import { creditDay, latestSpan, type DayCredit } from './credit';
import { shortDay } from './words';

// ── Words ─────────────────────────────────────────────────────────────────────

export const ICON_OF: Record<RoutineKind, IconName> = {
  PRAYERS: 'salah',
  QURAN: 'quran',
  DHIKR: 'dhikr',
  OTHER_PRAYER: 'salah',
  FASTING: 'fasting',
  CHARITY: 'charity',
  STUDY: 'learn',
  MOVEMENT: 'fitness',
  SLEEP: 'sleep',
  FOOD: 'health',
  SKILL: 'learn',
  CARE: 'health',
  CUSTOM: 'check',
};

/** The units each kind can be measured in, the usual one first (the API holds the same list). */
export const UNITS_OF: Record<RoutineKind, readonly RoutineUnit[]> = {
  PRAYERS: ['PRAYERS'],
  QURAN: ['PAGES', 'VERSES', 'MINUTES', 'TIMES'],
  DHIKR: ['COUNT', 'STEPS', 'TIMES'],
  OTHER_PRAYER: ['TIMES', 'RAKAHS'],
  FASTING: ['TIMES'],
  CHARITY: ['TIMES'],
  STUDY: ['MINUTES', 'PAGES', 'TIMES'],
  MOVEMENT: ['MINUTES', 'KM', 'WALKED', 'REPS', 'LAPS', 'TIMES'],
  SLEEP: ['MINUTES', 'TIMES'],
  FOOD: ['COUNT', 'TIMES'],
  SKILL: ['MINUTES', 'COUNT', 'TIMES'],
  CARE: ['TIMES'],
  CUSTOM: ['TIMES', 'MINUTES', 'COUNT', 'PAGES'],
};

const NOUN: Record<RoutineUnit, [one: string, many: string]> = {
  PRAYERS: ['prayer', 'prayers'],
  VERSES: ['verse', 'verses'],
  PAGES: ['page', 'pages'],
  MINUTES: ['minute', 'minutes'],
  COUNT: ['time', 'times'],
  RAKAHS: ['rakah', 'rakahs'],
  STEPS: ['dhikr', 'adhkar'],
  TIMES: ['time', 'times'],
  KM: ['km', 'km'],
  LAPS: ['lap', 'laps'],
  REPS: ['repetition', 'repetitions'],
  WALKED: ['step', 'steps'],
};

/** What is counted: a unit, or for a count a word of the person's own ("glasses"). */
export interface Measure {
  unit: RoutineUnit;
  word?: string;
}

/** They end in an s and are one: a lesson in Arabic, Turkish or German among them. */
const ONE_ALREADY = ['dars', 'ders', 'kurs', 'series', 'species'];
/** One of what they wrote as many: "glasses" is "glass", "cups" is "cup". Anything else stays as it is. */
export function oneOf(word: string): string {
  if (ONE_ALREADY.includes(word.toLowerCase())) return word;
  if (/(ss|x|zz|ch|sh)es$/i.test(word)) return word.slice(0, -2);
  if (/(calor|cook|mov|smooth|brown|self|vegg)ies$/i.test(word)) return word.slice(0, -1);
  if (/[^aeiou]ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  return /[^su]s$/i.test(word) ? word.slice(0, -1) : word;
}

export const unitNoun = ({ unit, word }: Measure, n: number): string => (word && unit === 'COUNT' ? (n === 1 ? oneOf(word) : word) : NOUN[unit][n === 1 ? 0 : 1]);

const GROUPED = new Intl.NumberFormat('en-GB');
export const number = (n: number): string => GROUPED.format(n);

/** So many times, for a dhikr in a list. */
export const COUNT: Measure = { unit: 'COUNT' };

/** From here on, minutes are easier to read as hours: "90 minutes", but "7 h 30 min". */
const HOURS_FROM = 120;

/** "1 page", "33 times", "10 minutes", "7 h 30 min", "8 glasses". */
export function amountWords(measure: Measure, n: number): string {
  if (measure.unit === 'MINUTES' && n >= HOURS_FROM) return n % 60 ? `${number(Math.floor(n / 60))} h ${n % 60} min` : `${number(n / 60)} hours`;
  return `${number(n)} ${unitNoun(measure, n)}`;
}

/** Done or not, with nothing to count. */
export const isSimple = (span: Pick<RoutineSpan, 'unit' | 'target'>): boolean => span.unit === 'TIMES' && span.target === 1;

/** What it asks for: "1 page", "4 adhkar", or nothing when it's only done or not. */
export function sizeWords(span: Pick<RoutineSpan, 'unit' | 'target' | 'word'>): string | null {
  return isSimple(span) ? null : amountWords(span, span.target);
}

/** Where the day stands: "1 page", "5 of 20 minutes", and what was really done once it's kept ("3 pages"). */
export function progressWords({ span, amount, target }: Pick<DayCredit, 'span' | 'amount' | 'target'>): string | null {
  if (isSimple(span)) return null;
  if (amount === 0) return amountWords(span, target);
  if (amount < target) return span.unit === 'MINUTES' && target >= HOURS_FROM ? `${amountWords(span, amount)} of ${amountWords(span, target)}` : `${number(amount)} of ${amountWords(span, target)}`;
  return amountWords(span, amount);
}

/** "1 of 3 this week", "3 times this week" once it's reached. Nothing on a week too short to ask any. */
export function weekWords({ week }: Pick<DayCredit, 'week'>, thisWeek = true): string | null {
  if (!week || (!week.of && !week.done)) return null;
  const which = thisWeek ? 'this week' : 'that week';
  return week.done < week.of ? `${week.done} of ${week.of} ${which}` : `${week.done} ${week.done === 1 ? 'time' : 'times'} ${which}`;
}

export const PART_WORDS: Record<RoutinePart, string> = { MORNING: 'Morning', DAY: 'Daytime', EVENING: 'Evening', ANY: 'Any time' };
export const PARTS: readonly RoutinePart[] = ['MORNING', 'DAY', 'EVENING', 'ANY'];

export const EVERY_DAY: readonly number[] = [0, 1, 2, 3, 4, 5, 6];
/** Monday first, as the app's weeks are. */
export const WEEK: readonly { day: number; letter: string; short: string; name: string }[] = [
  { day: 1, letter: 'M', short: 'Mon', name: 'Monday' },
  { day: 2, letter: 'T', short: 'Tue', name: 'Tuesday' },
  { day: 3, letter: 'W', short: 'Wed', name: 'Wednesday' },
  { day: 4, letter: 'T', short: 'Thu', name: 'Thursday' },
  { day: 5, letter: 'F', short: 'Fri', name: 'Friday' },
  { day: 6, letter: 'S', short: 'Sat', name: 'Saturday' },
  { day: 0, letter: 'S', short: 'Sun', name: 'Sunday' },
];

/** "Every day", "Mondays and Thursdays", "Mon, Wed, Fri". */
export function daysWords(days: readonly number[]): string {
  if (days.length === 7) return 'Every day';
  const chosen = WEEK.filter((d) => days.includes(d.day));
  if (chosen.length === 5 && !days.includes(0) && !days.includes(6)) return 'Monday to Friday';
  if (chosen.length === 1) return `${chosen[0]!.name}s`;
  if (chosen.length === 2) return `${chosen[0]!.name}s and ${chosen[1]!.name}s`;
  return chosen.map((d) => d.short).join(', ');
}

/** The white days, in the middle of each Islamic month. */
export const WHITE_DAYS: readonly number[] = [13, 14, 15];
<<<<<<< HEAD
/** Both Eids and the three days after Eid al-Adha: nobody is asked to fast on them. */
export const NO_FAST: readonly string[] = ['10/1', '12/10', '12/11', '12/12', '12/13'];
=======
>>>>>>> feat/own-lists

/** Which days a plan is on. */
export type When = Pick<RoutineSpan, 'days' | 'perWeek' | 'every' | 'month'>;

/** The one way it says when, with nothing left of the others: in the order the server settles them. */
export function whenOf({ days, perWeek, every, month }: When): When {
  if (perWeek) return { days: [...EVERY_DAY], perWeek };
  if (every) return { days: [...EVERY_DAY], every: { ...every } };
  if (month) return { days: [...EVERY_DAY], month: { ...month, on: [...month.on].sort((a, b) => a - b) } };
  return { days: [...days].sort((a, b) => a - b) };
}
/** "Every day", "3 times a week", "Mondays and Thursdays", "Every 3 days", "13, 14 and 15 of each Islamic month". */
export const whenWords = (span: When): string => (span.perWeek ? weeklyWords(span.perWeek) : span.every ? everyWords(span.every.days) : span.month ? monthWords(span.month) : daysWords(span.days));
/** "Every other day", "Every week", "Every 2 weeks", "Every 10 days". */
export const everyWords = (n: number): string => (n === 2 ? 'Every other day' : n === 7 ? 'Every week' : n % 7 === 0 ? `Every ${n / 7} weeks` : `Every ${n} days`);
export function monthWords({ of, on }: NonNullable<RoutineSpan['month']>): string {
  const dates = on.length > 4 ? `${on.length} dates` : on.length === 1 ? ordinal(on[0]!) : `${on.slice(0, -1).join(', ')} and ${on[on.length - 1]}`;
  return `${dates} of each ${of === 'ISLAMIC' ? 'Islamic ' : ''}month`;
}
/** "1st", "2nd", "13th". */
export const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
/** "Next on Sunday": for what isn't on days one knows by heart. */
<<<<<<< HEAD
export function nextOn(span: When, day: Day): string | null {
  if (!span.every && !span.month) return null;
  const [next] = nextDays(span, day, 1);
=======
export function nextOn(span: When, day: Day, kind?: RoutineKind): string | null {
  if (!span.every && !span.month) return null;
  const [next] = nextDays(span, day, 1, kind);
>>>>>>> feat/own-lists
  return next === undefined ? null : next === day ? 'Today' : `Next ${shortDay(next, day)}`;
}
export const weeklyWords = (n: number): string => (n === 1 ? 'Once a week' : n === 2 ? 'Twice a week' : `${n} times a week`);

/** An item's line in the routine: "1 page · Every day · Morning". */
export function planWords(item: Pick<RoutineItem, 'part' | 'spans' | 'usual'>, span: Pick<RoutineSpan, 'unit' | 'target' | 'word'> & When = latestSpan(item)): string {
  return [sizeWords(span), whenWords(span), item.part === 'ANY' ? null : PART_WORDS[item.part]].filter(Boolean).join(' · ');
}

// ── The routine on a day ──────────────────────────────────────────────────────

export interface DayItem {
  item: RoutineItem;
  credit: DayCredit;
}

const PART_ORDER: Record<RoutinePart, number> = { MORNING: 0, DAY: 1, ANY: 2, EVENING: 3 };

/** Morning things first, then the order the person gave them. */
export function byPart(a: RoutineItem, b: RoutineItem): number {
  return PART_ORDER[a.part] - PART_ORDER[b.part] || a.sortOrder - b.sortOrder;
}

/**
 * What the routine holds on a day: everything planned for it, and anything
 * done though it wasn't. What is asked so many times a week is there every
 * day of it (a fast not on Eid), and on an excused day everything still can be done. The five prayers are left out: they have a card of
 * their own, and are logged there.
 */
export function routineOn(items: readonly RoutineItem[] | undefined, day: Day, summary: DaySummary | undefined): DayItem[] {
  return (items ?? [])
    .filter((item) => item.kind !== 'PRAYERS')
    .slice()
    .sort(byPart)
    .flatMap((item) => {
      const credit = creditDay(item, day, summary);
<<<<<<< HEAD
      return credit && (credit.planned || credit.amount > 0 || credit.week || (credit.span.excused && fallsOn(credit.span, day))) ? [{ item, credit }] : [];
=======
      return credit && (credit.planned || credit.amount > 0 || ((credit.week || (credit.span.excused && fallsOn(credit.span, day))) && !leftOut(item.kind, day, credit.span.ramadan))) ? [{ item, credit }] : [];
>>>>>>> feat/own-lists
    });
}

export interface RoutineDaySplit {
  done: number;
  of: number;
}

/** "3 of 5": the things done, of the things in the routine that day. */
export function doneOf(rows: readonly DayItem[]): RoutineDaySplit {
  // Nothing was asked, so there's nothing to be done with: an excused day never says "All done"
  if (!rows.some((r) => r.credit.planned)) return { done: 0, of: 0 };
  // What the week has enough of or still has days for, and an excused day's, is there to do and not waited for (as Rhythm counts it)
  const asked = rows.filter((r) => r.credit.planned);
  return { done: asked.filter((r) => r.credit.kept).length, of: asked.length };
}

/** Taken up and not paused or taken out: it has a day ahead of it. */
export const isPaused = (item: RoutineItem, today: Day): boolean => !item.archivedAt && latestSpan(item).endDate !== null && latestSpan(item).endDate! < today;

// ── Changing it over time ─────────────────────────────────────────────────────

/**
 * A plan from a day on, as the server saves it: the days before keep the plan
 * they had, and anything planned after it goes.
 */
export function cutSpans(spans: readonly RoutineSpan[], from: Day): RoutineSpan[] {
  const before = shiftDay(from, -1);
  return spans.filter((s) => s.startDate < from).map((s) => (s.endDate === null || s.endDate >= from ? { ...s, endDate: before } : s));
}

export function planFrom(spans: readonly RoutineSpan[], from: Day, plan: Omit<RoutineSpan, 'startDate' | 'endDate'>): RoutineSpan[] {
  return [...cutSpans(spans, from), { ...plan, startDate: from, endDate: null }];
}

/** `from` is the first day without it: tomorrow when today's is already done. */
export function pauseFrom(spans: readonly RoutineSpan[], from: Day): RoutineSpan[] {
  const last = spans[spans.length - 1];
  if (!last || (last.endDate !== null && last.endDate < from)) return [...spans];
  const cut = cutSpans(spans, from);
  // Paused on the day it began: an empty span keeps the size for when it's taken up again
  return last.startDate >= from ? [...cut, { ...last, startDate: from, endDate: shiftDay(from, -1) }] : cut;
}

export function resumeFrom(spans: readonly RoutineSpan[], from: Day): RoutineSpan[] {
  const last = spans[spans.length - 1];
  if (!last || last.endDate === null) return [...spans];
  return [...cutSpans(spans, from), { ...last, startDate: from, endDate: null }];
}

// ── Sizes ─────────────────────────────────────────────────────────────────────

/** Sizes to choose from with one tap; any other can be typed. */
export const SIZES: Partial<Record<RoutineUnit, readonly number[]>> = {
  PAGES: [1, 2, 4, 5, 10, 20],
  VERSES: [1, 3, 5, 10, 20, 50],
  MINUTES: [5, 10, 15, 30, 60],
  COUNT: [10, 33, 100, 300],
  KM: [1, 2, 3, 5, 10],
  LAPS: [5, 10, 20, 40],
  REPS: [10, 20, 30, 50],
  WALKED: [3000, 5000, 8000, 10000],
  RAKAHS: [2, 3, 4, 8],
};

/** The sizes to choose from: nights are longer than the other minutes. */
export const sizesOf = (kind: RoutineKind, unit: RoutineUnit): readonly number[] | undefined => (kind === 'SLEEP' && unit === 'MINUTES' ? NIGHTS : unit === 'COUNT' && COUNTED_SMALL.includes(kind) ? [1, 2, 3, 5, 8, 10] : SIZES[unit]);
const NIGHTS = [360, 420, 450, 480, 540];
const COUNTED_SMALL: readonly RoutineKind[] = ['FOOD', 'SKILL'];
/** What one is called on a small button: "30", and "7 h" or "7 h 30" for a night. */
export const sizeLabel = (kind: RoutineKind, n: number): string => (kind === 'SLEEP' && n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60}` : ''}` : number(n));

/** How much one press of the stepper changes it: 1 page, 5 minutes. Any other amount can be typed. */
export function stepOf(unit: RoutineUnit, value: number): number {
  if (unit === 'MINUTES') return value >= HOURS_FROM ? 15 : value >= 5 ? 5 : 1;
  if (unit === 'WALKED') return 500;
  if (unit === 'COUNT') return value >= 100 ? 50 : 1;
  return 1;
}

/** The next size up or down, for growing it or making it lighter; null when there is none. */
export function nextSize(unit: RoutineUnit, target: number, way: 'up' | 'down'): number | null {
  // Two at a time: Witr stays odd, and the rest stay in pairs
  if (unit === 'RAKAHS') {
    const next = target + (way === 'up' ? 2 : -2);
    return next >= 1 && next <= 12 ? next : null;
  }
  const sizes = SIZES[unit];
  if (!sizes) return null;
  if (way === 'up') return sizes.find((s) => s > target) ?? null;
  return [...sizes].reverse().find((s) => s < target) ?? null;
}

export const MAX_SIZE = 100_000;

// ── Goals ─────────────────────────────────────────────────────────────────────

/** Where a goal's milestones fall: each quarter of the way, and every step of a small goal (the server's rule). */
export function milestonesAt(target: number): number[] {
  if (target <= 4) return Array.from({ length: target }, (_, i) => i + 1);
  return [...new Set([0.25, 0.5, 0.75, 1].map((q) => Math.ceil(target * q)))];
}

/** How many days it is asked on between two days, both included. */
<<<<<<< HEAD
export function plannedDays({ perWeek, ...falls }: When, start: Day, end: Day): number {
  if (perWeek) return Math.round(((Math.round((fromDay(end).getTime() - fromDay(start).getTime()) / 86_400_000) + 1) * perWeek) / 7);
  let n = 0;
  for (let d = start; d <= end; d = shiftDay(d, 1)) if (fallsOn(falls, d)) n += 1;
  return n;
=======
export function plannedDays({ perWeek, ...falls }: When, start: Day, end: Day, kind?: RoutineKind): number {
  let n = 0;
  for (let d = start; d <= end; d = shiftDay(d, 1)) if ((perWeek || fallsOn(falls, d)) && !leftOut(kind, d)) n += 1;
  return perWeek ? Math.round((n * perWeek) / 7) : n;
>>>>>>> feat/own-lists
}

/**
 * How many days to begin a goal with. Room for a hard day: about four in five,
 * so a missed day never ends it. Not for the five prayers: they are asked of
 * every day, and the app never says that fewer is enough.
 */
export const kindTarget = (planned: number, kind: RoutineKind): number =>
  kind === 'PRAYERS' ? Math.max(1, planned) : Math.max(1, planned <= 3 ? planned : Math.round(planned * 0.8));

export type GoalState = 'open' | 'reached' | 'over' | 'letGo';

/** Where a goal stands today. `over`: its last day has gone by without reaching it. */
export function goalState(goal: Goal, today: Day): GoalState {
  if (goal.reachedOn) return 'reached';
  if (goal.endedOn) return 'letGo';
  return goal.endDate !== null && goal.endDate < today ? 'over' : 'open';
}

export const measureOf = (goal: Pick<Goal, 'unit' | 'word'>): Measure => ({ unit: goal.unit ?? 'TIMES', ...(goal.word ? { word: goal.word } : null) });
/** The routine items it is about, however many. */
export const itemsOf = (goal: Pick<Goal, 'itemId' | 'itemIds'>): readonly string[] => goal.itemIds ?? (goal.itemId ? [goal.itemId] : []);

/** How far it has come, 0 to 1. */
export const goalProgress = (goal: Pick<Goal, 'value' | 'target'>): number => Math.min(1, goal.value / goal.target);

/** "12 of 25 days", "40 of 100 pages", "2 of 5 milestones". */
export function goalWords(goal: Pick<Goal, 'kind' | 'value' | 'target' | 'unit' | 'word'>): string {
  const noun = goal.kind === 'KEEP' ? (goal.target === 1 ? 'day' : 'days') : goal.kind === 'STEPS' ? (goal.target === 1 ? 'milestone' : 'milestones') : unitNoun(measureOf(goal), goal.target);
  return `${number(goal.value)} of ${number(goal.target)} ${noun}`;
}

/** What was done of it, on its own: "18 days", "40 pages". */
export function goalDone(goal: Pick<Goal, 'kind' | 'value' | 'unit' | 'word'>): string {
  const one = goal.value === 1;
  const noun = goal.kind === 'KEEP' ? (one ? 'day' : 'days') : goal.kind === 'STEPS' ? (one ? 'milestone' : 'milestones') : unitNoun(measureOf(goal), goal.value);
  return `${number(goal.value)} ${noun}`;
}

/** The next milestone not reached yet. */
export function nextMilestone(goal: Goal): Goal['milestones'][number] | null {
  return goal.milestones.find((m) => m.reachedOn === null) ?? null;
}

/** "5 more pages to halfway", "1 more day to the goal", "Next: Learn al-Mulk". */
export function nextWords(goal: Goal): string | null {
  const next = nextMilestone(goal);
  if (!next) return null;
  if (goal.kind === 'STEPS') return `Next: ${next.title}`;
  const left = next.at - goal.value;
  const noun = goal.kind === 'KEEP' ? (left === 1 ? 'day' : 'days') : unitNoun(measureOf(goal), left);
  return `${number(left)} more ${noun} to ${markWords(next.at, goal.target)}`;
}

/** "a quarter", "halfway", "three quarters", "the goal"; the number itself for a small one. */
export function markWords(at: number, target: number): string {
  if (at >= target) return 'the goal';
  if (target <= 4) return number(at);
  const share = at / target;
  if (share < 0.375) return 'a quarter of the way';
  return share < 0.625 ? 'halfway' : 'three quarters of the way';
}

/** "Until Sunday 3 January", "5 days left", "Last day today"; null with no last day. */
export function timeLeft(goal: Pick<Goal, 'endDate'>, today: Day): string | null {
  if (!goal.endDate || goal.endDate < today) return null;
  const left = Math.round((fromDay(goal.endDate).getTime() - fromDay(today).getTime()) / 86_400_000);
  if (left === 0) return 'Last day today';
  return `${left} ${left === 1 ? 'day' : 'days'} left`;
}

/** How many goals Today has room for. */
const SHOWN = 2;
/** A goal just reached, or whose days have just gone by, stays this long: there is something to see or decide. */
const NEWS_DAYS = 2;

/** What Today shows of the goals: anything that just finished, then the ones closest to their next milestone. */
export function goalsForToday(goals: readonly Goal[], today: Day): Goal[] {
  const since = shiftDay(today, -NEWS_DAYS);
  const news = goals.filter((g) => {
    const state = goalState(g, today);
    return (state === 'reached' && g.reachedOn! >= since) || (state === 'over' && g.endDate! >= since);
  });
  const left = (g: Goal) => ((nextMilestone(g)?.at ?? g.target) - g.value) / g.target;
  const open = goals.filter((g) => goalState(g, today) === 'open' && g.startDate <= today).sort((a, b) => left(a) - left(b));
  return [...news, ...open].slice(0, SHOWN);
}

export const PRAYER_NAMES: Record<FivePrayer, string> = { FAJR: 'Fajr', ZUHR: 'Dhuhr', ASR: 'Asr', MAGHRIB: 'Maghrib', ISHA: 'Isha' };
export const FIVE: readonly FivePrayer[] = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'];
