import type { Goal, GoalKind, GoalStep, RoutineItem, RoutineUnit } from '@/api/routine';
import { addMonths, endOfYear } from 'date-fns';
import { fromDay, shiftDay, toDay, type Day } from '@/features/shared/dates';
import { latestSpan } from './credit';
import { cleanName } from './draft';
import { amountWords, itemsOf, kindTarget, plannedDays } from './logic';
import type { CreateGoalVars } from './mutations';

export const GOAL_TITLE_MAX = 120;
export const GOAL_STEPS_MAX = 30;
/** The API's longest goal. */
const MAX_DAYS = 366;

/** Items that can be added up to a total: pages, verses, minutes … */
export const isCounted = (unit: RoutineUnit): boolean => unit !== 'STEPS' && unit !== 'TIMES' && unit !== 'PRAYERS';

export type Until = 'week' | 'fortnight' | 'month' | 'quarter' | 'year' | 'none' | 'date';

export interface GoalDraft {
  id: string | null;
  kind: GoalKind;
  /** What it is about; one thing or several. None for milestones of one's own. */
  itemIds: string[];
  title: string;
  /** The person wrote the title themselves, so it no longer follows the rest. */
  ownTitle: boolean;
  target: number;
  /** The person chose the number of days themselves. */
  ownTarget: boolean;
  until: Until;
  endDate: Day | null;
  startDate: Day;
  steps: GoalStep[];
}

export const UNTIL: Record<GoalKind, readonly { value: Until; label: string }[]> = {
  KEEP: [
    { value: 'week', label: 'One week' },
    { value: 'fortnight', label: 'Two weeks' },
    { value: 'month', label: 'A month' },
    { value: 'quarter', label: 'Three months' },
    { value: 'date', label: 'Pick a day' },
  ],
  REACH: [
    { value: 'none', label: 'No last day' },
    { value: 'month', label: 'A month' },
    { value: 'quarter', label: 'Three months' },
    { value: 'year', label: 'End of the year' },
    { value: 'date', label: 'Pick a day' },
  ],
  STEPS: [
    { value: 'none', label: 'No last day' },
    { value: 'month', label: 'A month' },
    { value: 'quarter', label: 'Three months' },
    { value: 'year', label: 'End of the year' },
    { value: 'date', label: 'Pick a day' },
  ],
};

/** The last day a choice stands for, counted from the first. */
export function endFor(until: Until, start: Day, picked: Day | null): Day | null {
  switch (until) {
    case 'week':
      return shiftDay(start, 6);
    case 'fortnight':
      return shiftDay(start, 13);
    case 'month':
      return shiftDay(start, 29);
    case 'quarter':
      return shiftDay(toDay(addMonths(fromDay(start), 3)), -1);
    case 'year': {
      const end = toDay(endOfYear(fromDay(start)));
      return end;
    }
    case 'date':
      return picked;
    default:
      return null;
  }
}

/** The furthest last day a goal can have. */
export const latestEnd = (start: Day): Day => shiftDay(start, MAX_DAYS - 1);

export function emptyGoal(kind: GoalKind, today: Day): GoalDraft {
  const until: Until = kind === 'KEEP' ? 'month' : 'none';
  return { id: null, kind, itemIds: [], title: '', ownTitle: false, target: kind === 'REACH' ? 100 : 1, ownTarget: false, until, endDate: endFor(until, today, null), startDate: today, steps: [] };
}

/** Days that something of it falls on before the goal ends: the most a KEEP goal can ask for. */
export function daysToKeep(items: readonly RoutineItem[], d: Pick<GoalDraft, 'startDate' | 'endDate'>): number {
  if (!items.length || !d.endDate) return 1;
  const { startDate, endDate } = d;
<<<<<<< HEAD
  const spans = items.map(latestSpan);
  // Days of the week together: Mondays for one and Thursdays for another are two days
  const fixed = [...new Set(spans.filter((s) => !s.perWeek && !s.every && !s.month).flatMap((s) => s.days))];
  return Math.max(1, plannedDays({ days: fixed }, startDate, endDate), ...spans.filter((s) => s.perWeek || s.every || s.month).map((s) => plannedDays(s, startDate, endDate)));
=======
  const plans = items.map((item) => ({ kind: item.kind, span: latestSpan(item) }));
  // Days of the week together: Mondays for one and Thursdays for another are two days
  const fixed = plans.filter(({ span: s }) => !s.perWeek && !s.every && !s.month);
  const days = [...new Set(fixed.flatMap(({ span }) => span.days))];
  // Only fasts among them: Eid is no day for any
  const kind = fixed.every((p) => p.kind === 'FASTING') ? 'FASTING' : undefined;
  return Math.max(1, plannedDays({ days }, startDate, endDate, kind), ...plans.filter((p) => !fixed.includes(p)).map((p) => plannedDays(p.span, startDate, endDate, p.kind)));
>>>>>>> feat/own-lists
}

/** Whether something can be part of a goal with what was chosen already: a total only adds up what is counted the same way. */
export function fitsWith(kind: GoalKind, item: RoutineItem, chosen: readonly RoutineItem[]): boolean {
  if (kind !== 'REACH' || !chosen.length) return true;
  const [a, b] = [latestSpan(item), latestSpan(chosen[0]!)];
  return a.unit === b.unit && a.word === b.word;
}

/** "Quran", "Quran and Witr", "Quran, Witr and 2 more". */
export function namesOf(items: readonly Pick<RoutineItem, 'name'>[]): string {
  const names = items.map((i) => i.name);
  if (names.length <= 2) return names.join(' and ');
  return names.length === 3 ? `${names[0]}, ${names[1]} and ${names[2]}` : `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

/** The draft with what follows from the rest filled in: a kind number of days, and a name to go with it. */
export function settle(d: GoalDraft, items: readonly RoutineItem[]): GoalDraft {
  const next = { ...d };
  if (d.kind === 'KEEP' && items.length) {
    const most = daysToKeep(items, d);
    next.target = d.ownTarget ? Math.min(d.target, most) : kindTarget(most, items.find((i) => i.kind === 'PRAYERS')?.kind ?? items[0]!.kind);
  }
  if (!d.ownTitle) next.title = suggestedTitle(next, items);
  return next;
}

const KEEP_FOR: Partial<Record<Until, string>> = { week: ' for a week', fortnight: ' for two weeks', month: ' for a month', quarter: ' for three months' };

export function suggestedTitle(d: Pick<GoalDraft, 'kind' | 'target' | 'until'>, items: readonly RoutineItem[]): string {
  if (!items.length) return '';
  const name = namesOf(items);
  if (d.kind === 'KEEP') return `${name}${KEEP_FOR[d.until] ?? ''}`.slice(0, GOAL_TITLE_MAX);
  if (d.kind === 'REACH') return `${amountWords(latestSpan(items[0]!), d.target)}: ${name}`.slice(0, GOAL_TITLE_MAX);
  return '';
}

export function goalProblem(d: GoalDraft): { field: 'item' | 'title' | 'steps'; message: string } | null {
  if (d.kind !== 'STEPS' && !d.itemIds.length) return { field: 'item', message: 'Choose what this is about' };
  if (!cleanName(d.title)) return { field: 'title', message: 'Give it a name' };
  if (d.kind === 'STEPS' && !d.steps.some((s) => cleanName(s.title))) return { field: 'steps', message: 'Write at least one milestone' };
  return null;
}

const cleanSteps = (steps: GoalStep[]): GoalStep[] => steps.map((s) => ({ ...s, title: cleanName(s.title) })).filter((s) => s.title);

export function goalVars(d: GoalDraft, items: readonly RoutineItem[], createdAt: string): CreateGoalVars {
  const steps = d.kind === 'STEPS' ? cleanSteps(d.steps) : [];
  return {
    kind: d.kind,
    title: cleanName(d.title),
    itemIds: d.kind === 'STEPS' ? [] : d.itemIds,
    unit: d.kind === 'REACH' && items[0] ? latestSpan(items[0]).unit : null,
    word: d.kind === 'REACH' && items[0] ? latestSpan(items[0]).word : undefined,
    target: d.kind === 'STEPS' ? steps.length : d.target,
    startDate: d.startDate,
    endDate: d.endDate,
    steps,
    createdAt,
  };
}

export function draftOfGoal(g: Goal): GoalDraft {
  return {
    id: g.id,
    kind: g.kind,
    itemIds: [...itemsOf(g)],
    title: g.title,
    ownTitle: true,
    target: g.target,
    ownTarget: true,
    until: g.endDate ? 'date' : 'none',
    endDate: g.endDate,
    startDate: g.startDate,
    steps: g.steps,
  };
}
