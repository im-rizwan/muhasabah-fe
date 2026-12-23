import type { FivePrayer, Goal, RoutineItem, RoutineKind, RoutinePart, RoutineSpan, RoutineUnit } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
import type { IconName } from '@/components/ui/Icon';
import { fromDay, shiftDay, type Day } from '@/features/shared/dates';
import { creditDay, latestSpan, type DayCredit } from './credit';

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
  STUDY: ['MINUTES', 'TIMES'],
  MOVEMENT: ['MINUTES', 'TIMES'],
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
};

export const unitNoun = (unit: RoutineUnit, n: number): string => NOUN[unit][n === 1 ? 0 : 1];

const GROUPED = new Intl.NumberFormat('en-GB');
export const number = (n: number): string => GROUPED.format(n);

/** "1 page", "33 times", "10 minutes". */
export const amountWords = (unit: RoutineUnit, n: number): string => `${number(n)} ${unitNoun(unit, n)}`;

/** Done or not, with nothing to count. */
export const isSimple = (span: Pick<RoutineSpan, 'unit' | 'target'>): boolean => span.unit === 'TIMES' && span.target === 1;

/** What it asks for: "1 page", "4 adhkar", or nothing when it's only done or not. */
export function sizeWords(span: Pick<RoutineSpan, 'unit' | 'target'>): string | null {
  return isSimple(span) ? null : amountWords(span.unit, span.target);
}

/** Where the day stands: "1 page", "5 of 20 minutes", and what was really done once it's kept ("3 pages"). */
export function progressWords({ span, amount, target }: Pick<DayCredit, 'span' | 'amount' | 'target'>): string | null {
  if (isSimple(span)) return null;
  if (amount === 0) return amountWords(span.unit, target);
  if (amount < target) return `${number(amount)} of ${amountWords(span.unit, target)}`;
  return amountWords(span.unit, amount);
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

/** An item's line in the routine: "1 page · Every day · Morning". */
export function planWords(item: Pick<RoutineItem, 'part' | 'spans'>): string {
  const span = latestSpan(item);
  return [sizeWords(span), daysWords(span.days), item.part === 'ANY' ? null : PART_WORDS[item.part]].filter(Boolean).join(' · ');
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
 * done though it wasn't. The five prayers are left out: they have a card of
 * their own, and are logged there.
 */
export function routineOn(items: readonly RoutineItem[] | undefined, day: Day, summary: DaySummary | undefined): DayItem[] {
  return (items ?? [])
    .filter((item) => item.kind !== 'PRAYERS')
    .slice()
    .sort(byPart)
    .flatMap((item) => {
      const credit = creditDay(item, day, summary);
      return credit && (credit.planned || credit.amount > 0) ? [{ item, credit }] : [];
    });
}

export interface RoutineDaySplit {
  done: number;
  of: number;
}

/** "3 of 5": the things done, of the things in the routine that day. */
export function doneOf(rows: readonly DayItem[]): RoutineDaySplit {
  return { done: rows.filter((r) => r.credit.kept).length, of: rows.length };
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
  RAKAHS: [2, 3, 4, 8],
};

/** How much one press of the stepper changes it: 1 page, 5 minutes. Any other amount can be typed. */
export function stepOf(unit: RoutineUnit, value: number): number {
  if (unit === 'MINUTES') return value >= 5 ? 5 : 1;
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

/** How many days of the week it falls on between two days, both included. */
export function plannedDays(days: readonly number[], start: Day, end: Day): number {
  let n = 0;
  for (let d = start; d <= end; d = shiftDay(d, 1)) if (days.includes(fromDay(d).getDay())) n += 1;
  return n;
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

/** How far it has come, 0 to 1. */
export const goalProgress = (goal: Pick<Goal, 'value' | 'target'>): number => Math.min(1, goal.value / goal.target);

/** "12 of 25 days", "40 of 100 pages", "2 of 5 milestones". */
export function goalWords(goal: Pick<Goal, 'kind' | 'value' | 'target' | 'unit'>): string {
  const noun = goal.kind === 'KEEP' ? (goal.target === 1 ? 'day' : 'days') : goal.kind === 'STEPS' ? (goal.target === 1 ? 'milestone' : 'milestones') : unitNoun(goal.unit ?? 'TIMES', goal.target);
  return `${number(goal.value)} of ${number(goal.target)} ${noun}`;
}

/** What was done of it, on its own: "18 days", "40 pages". */
export function goalDone(goal: Pick<Goal, 'kind' | 'value' | 'unit'>): string {
  const one = goal.value === 1;
  const noun = goal.kind === 'KEEP' ? (one ? 'day' : 'days') : goal.kind === 'STEPS' ? (one ? 'milestone' : 'milestones') : unitNoun(goal.unit ?? 'TIMES', goal.value);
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
  const noun = goal.kind === 'KEEP' ? (left === 1 ? 'day' : 'days') : unitNoun(goal.unit ?? 'TIMES', left);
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
