import type { Goal, GoalKind, GoalStep, RoutineItem, RoutineUnit } from '@/api/routine';
import { addMonths, endOfYear } from 'date-fns';
import { fromDay, shiftDay, toDay, type Day } from '@/features/shared/dates';
import { latestSpan } from './credit';
import { cleanName } from './draft';
import { amountWords, kindTarget, plannedDays } from './logic';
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
  itemId: string | null;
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
  return { id: null, kind, itemId: null, title: '', ownTitle: false, target: kind === 'REACH' ? 100 : 1, ownTarget: false, until, endDate: endFor(until, today, null), startDate: today, steps: [] };
}

/** Days the item falls on before the goal ends: the most a KEEP goal can ask for. */
export function daysToKeep(item: RoutineItem | null, d: Pick<GoalDraft, 'startDate' | 'endDate'>): number {
  if (!item || !d.endDate) return 1;
  return Math.max(1, plannedDays(latestSpan(item).days, d.startDate, d.endDate));
}

/** The draft with what follows from the rest filled in: a kind number of days, and a name to go with it. */
export function settle(d: GoalDraft, item: RoutineItem | null): GoalDraft {
  const next = { ...d };
  if (d.kind === 'KEEP' && item) {
    const most = daysToKeep(item, d);
    next.target = d.ownTarget ? Math.min(d.target, most) : kindTarget(most, item.kind);
  }
  if (!d.ownTitle) next.title = suggestedTitle(next, item);
  return next;
}

const KEEP_FOR: Partial<Record<Until, string>> = { week: ' for a week', fortnight: ' for two weeks', month: ' for a month', quarter: ' for three months' };

export function suggestedTitle(d: Pick<GoalDraft, 'kind' | 'target' | 'until'>, item: RoutineItem | null): string {
  if (!item) return '';
  if (d.kind === 'KEEP') return `${item.name}${KEEP_FOR[d.until] ?? ''}`.slice(0, GOAL_TITLE_MAX);
  if (d.kind === 'REACH') return `${amountWords(latestSpan(item).unit, d.target)}: ${item.name}`.slice(0, GOAL_TITLE_MAX);
  return '';
}

export function goalProblem(d: GoalDraft): { field: 'item' | 'title' | 'steps'; message: string } | null {
  if (d.kind !== 'STEPS' && !d.itemId) return { field: 'item', message: 'Choose what this is about' };
  if (!cleanName(d.title)) return { field: 'title', message: 'Give it a name' };
  if (d.kind === 'STEPS' && !d.steps.some((s) => cleanName(s.title))) return { field: 'steps', message: 'Write at least one milestone' };
  return null;
}

const cleanSteps = (steps: GoalStep[]): GoalStep[] => steps.map((s) => ({ ...s, title: cleanName(s.title) })).filter((s) => s.title);

export function goalVars(d: GoalDraft, item: RoutineItem | null, createdAt: string): CreateGoalVars {
  const steps = d.kind === 'STEPS' ? cleanSteps(d.steps) : [];
  return {
    kind: d.kind,
    title: cleanName(d.title),
    itemId: d.kind === 'STEPS' ? null : d.itemId,
    unit: d.kind === 'REACH' && item ? latestSpan(item).unit : null,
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
    itemId: g.itemId,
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
