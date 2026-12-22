import type { FivePrayer, RoutineItem, RoutineKind, RoutinePart, RoutineStep, RoutineUnit } from '@/api/routine';
import type { CustomItem } from '@/api/lists';
import { shiftDay, type Day } from '@/features/shared/dates';
import { latestSpan } from './credit';
import { EVERY_DAY, kindTarget, plannedDays } from './logic';
import type { CreateGoalVars, CreateItemVars, Plan } from './mutations';
import { PERIODS, type Period, type Starter } from './starters';

/** The API's limits. */
export const NAME_MAX = 80;
export const STEPS_MAX = 20;

/** An item as its sheet holds it, being added or changed. */
export interface ItemDraft {
  /** null: being added. */
  id: string | null;
  kind: RoutineKind;
  name: string;
  refId: string | null;
  part: RoutinePart;
  unit: RoutineUnit;
  target: number;
  days: number[];
  prayers: FivePrayer[];
  steps: RoutineStep[];
  /** Adding only: how long to try it for. */
  period: Period;
}

export function draftOfStarter(starter: Starter, lists: readonly CustomItem[] = [], period: Period = 'none'): ItemDraft {
  const ref = refOf(starter, lists);
  return {
    id: null,
    kind: starter.kind,
    name: starter.own ? '' : starter.title,
    refId: ref?.id ?? null,
    part: starter.part,
    unit: starter.unit,
    target: starter.target,
    days: [...starter.days],
    prayers: [...(starter.prayers ?? [])],
    steps: [...(starter.steps ?? [])],
    period,
  };
}

const refOf = (starter: Starter, lists: readonly CustomItem[]) => (starter.refName ? lists.find((i) => i.name === starter.refName && !i.archivedAt) : undefined);

/**
 * A starter ticked on the first page, where nothing shows what it counts. One
 * that stands for a thing of its own (Witr) whose list never came is kept as
 * the person's own words: it counts when ticked, never when another prayer or
 * dhikr is logged.
 */
export function draftOfFirst(starter: Starter, lists: readonly CustomItem[], period: Period): ItemDraft {
  const draft = draftOfStarter(starter, lists, period);
  return starter.refName && !draft.refId ? { ...draft, kind: 'CUSTOM' } : draft;
}

export function draftOfItem(item: RoutineItem): ItemDraft {
  const span = latestSpan(item);
  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    refId: item.refId,
    part: item.part,
    unit: span.unit,
    target: span.target,
    days: [...span.days],
    prayers: [...span.prayers],
    steps: [...span.steps],
    period: 'none',
  };
}

export const NAME_ERROR = 'Give it a name';
export const NAME_TOO_LONG = `Keep it to ${NAME_MAX} characters`;

/** Why it can't be saved yet, or null. */
export function draftProblem(d: ItemDraft): { field: 'name' | 'steps' | 'days' | 'prayers'; message: string } | null {
  const name = cleanName(d.name);
  if (!name) return { field: 'name', message: NAME_ERROR };
  if (name.length > NAME_MAX) return { field: 'name', message: NAME_TOO_LONG };
  if (d.unit === 'PRAYERS' && d.prayers.length === 0) return { field: 'prayers', message: 'Choose at least one prayer' };
  if (d.unit === 'STEPS' && d.steps.length === 0) return { field: 'steps', message: 'Add at least one dhikr' };
  if (d.days.length === 0) return { field: 'days', message: 'Choose at least one day' };
  return null;
}

export const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ');

/** What the API is asked for: a list and the prayers are counted by how many there are. */
export function planOf(d: ItemDraft): Plan {
  const days = [...d.days].sort((a, b) => a - b);
  if (d.unit === 'STEPS') return { unit: 'STEPS', target: d.steps.length, days, prayers: [], steps: d.steps };
  if (d.unit === 'PRAYERS') return { unit: 'PRAYERS', target: d.prayers.length, days, prayers: d.prayers, steps: [] };
  return { unit: d.unit, target: d.target, days, prayers: [], steps: [] };
}

export const samePlan = (a: Plan, b: Plan): boolean => JSON.stringify(a) === JSON.stringify(b);

export function createVars(d: ItemDraft, items: readonly RoutineItem[], startDate: Day, createdAt: string): CreateItemVars {
  return {
    kind: d.kind,
    name: cleanName(d.name),
    refId: d.refId,
    part: d.part,
    ...planOf(d),
    startDate,
    sortOrder: Math.max(-1, ...items.filter((i) => !i.archivedAt).map((i) => i.sortOrder)) + 1,
    createdAt,
  };
}

const PERIOD_WORDS: Record<Period, string> = { week: 'a week', fortnight: 'two weeks', month: 'a month', none: 'good' };

/** The goal that goes with trying it for a while: most of its days, so a hard day doesn't end it (kindTarget). */
export function periodGoal(d: Pick<ItemDraft, 'kind' | 'name' | 'days' | 'period'>, itemId: string, startDate: Day, createdAt: string): CreateGoalVars | null {
  const length = PERIODS.find((p) => p.value === d.period)!.days;
  if (!length) return null;
  const endDate = shiftDay(startDate, length - 1);
  const planned = plannedDays(d.days.length ? d.days : EVERY_DAY, startDate, endDate);
  if (planned === 0) return null;
  return { kind: 'KEEP', title: `${cleanName(d.name)} for ${PERIOD_WORDS[d.period]}`, itemId, unit: null, target: kindTarget(planned, d.kind), startDate, endDate, steps: [], createdAt };
}
