import type { FivePrayer, RoutineItem, RoutineKind, RoutinePart, RoutineSpan, RoutineStep, RoutineUnit } from '@/api/routine';
import type { CustomItem } from '@/api/lists';
import { suggest, waysFor, type Habit, type HabitReminder } from '@/features/reminders/fit';
import type { ReminderSettings } from '@/features/reminders/settings';
import { shiftDay, type Day } from '@/features/shared/dates';
import { latestSpan } from './credit';
import { isIbadahByItself } from './ibadah';
import { EVERY_DAY, kindTarget, plannedDays, planWords, whenOf, type When } from './logic';
import type { CreateGoalVars, CreateItemVars, Plan } from './mutations';
import { spotForNew } from './order';
import { LIST_OF, PERIODS, type Period, type Starter } from './starters';

/** The API's limits. */
export const NAME_MAX = 80;
export const STEPS_MAX = 20;
export const WORD_MAX = 24;

/** An item as its sheet holds it, being added or changed. */
export interface ItemDraft {
  /** null: being added. */
  id: string | null;
  kind: RoutineKind;
  name: string;
  refId: string | null;
  part: RoutinePart;
  unit: RoutineUnit;
  /** What a count is called, when it's a word of their own: "glasses". */
  word?: string;
  target: number;
  days: number[];
  /** So many times a week, in place of the days. */
  perWeek?: number;
  /** Every so many days, in place of the days. */
  every?: When['every'];
  /** Dates in the month, in place of the days. */
  month?: When['month'];
  prayers: FivePrayer[];
  steps: RoutineStep[];
  /** Whether it stands with their ibadah on Today, once they said so. */
  ibadah?: boolean;
  /** Adding only: how long to try it for. */
  period: Period;
  /** What it counts was chosen by hand, "any" included: it isn't looked up again. */
  refChosen?: boolean;
  /** It counts by its own name, which joins the person's list when it's saved (useAddFromDraft.ts). */
  newRef?: boolean;
  /** How it is reminded of; null: with the others. Kept beside the item, not in it (features/reminders). */
  remind?: HabitReminder | null;
  /** That was chosen by hand: until then it is what suits the habit, and changes along with it. */
  remindChosen?: boolean;
}

/** The habit as a reminder has to know it. */
export const habitOfDraft = (d: ItemDraft): Habit => ({ kind: d.kind, unit: d.unit, target: d.unit === 'STEPS' ? 1 : d.target, name: d.name, part: d.part, ...(d.word ? { word: d.word } : null) });
/** What a draft is reminded with: their own choice for as long as it can still be had, or what suits it. */
export function remindOf(d: ItemDraft, quiet: ReminderSettings['quiet']): HabitReminder | null {
  const habit = habitOfDraft(d);
  if (d.remindChosen && d.remind !== undefined && waysFor(habit, quiet).includes(d.remind?.way ?? null)) return d.remind;
  return suggest(habit, quiet);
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
    ...(starter.word ? { word: starter.word } : null),
    target: starter.target,
    days: [...starter.days],
    ...(starter.month ? { month: starter.month } : null),
    prayers: [...(starter.prayers ?? [])],
    steps: [...(starter.steps ?? [])],
    period,
    ...(starter.own && starter.named ? { newRef: true, refChosen: true } : {}),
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
  return settleFirst(draftOfStarter(starter, lists, period), starter, lists);
}

/** The same for one changed on that page: what it counts is looked up again, unless it was chosen by hand. */
export function settleFirst(draft: ItemDraft, starter: Starter, lists: readonly CustomItem[]): ItemDraft {
  if (!starter.refName || draft.refId || draft.refChosen || draft.unit === 'STEPS') return draft;
  const ref = refOf(starter, lists);
  if (ref) return { ...draft, refId: ref.id };
  // It is still what it was: a Witr stands with the prayers
  return { ...draft, kind: 'CUSTOM', ...(draft.ibadah === undefined && isIbadahByItself(draft) ? { ibadah: true } : null), unit: draft.unit === 'RAKAHS' ? 'COUNT' : draft.unit };
}

/** What a draft asks for, in the words of the routine's own rows: "5 pages · Every day · Morning". */
export const draftWords = (d: ItemDraft): string => planWords({ part: d.part, spans: [{ startDate: '', endDate: null, ...planOf(d) }] });

/** `span`: what a version makes of it, in place of its usual size. */
export function draftOfItem(item: RoutineItem, span: Omit<RoutineSpan, 'startDate' | 'endDate'> = latestSpan(item)): ItemDraft {
  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    refId: item.refId,
    part: item.part,
    unit: span.unit,
    target: span.target,
    ...whenOf(span),
    ...(span.word ? { word: span.word } : null),
    prayers: [...span.prayers],
    steps: [...span.steps],
    ...(item.ibadah === undefined ? null : { ibadah: item.ibadah }),
    period: 'none',
  };
}

export const NAME_ERROR = 'Give it a name';
export const NAME_TOO_LONG = `Keep it to ${NAME_MAX} characters`;

/** Why it can't be saved yet, or null. */
export function draftProblem(d: ItemDraft): { field: 'name' | 'word' | 'steps' | 'days' | 'prayers'; message: string } | null {
  const name = cleanName(d.name);
  if (!name) return { field: 'name', message: NAME_ERROR };
  if (name.length > NAME_MAX) return { field: 'name', message: NAME_TOO_LONG };
  // The lists take no name of one letter
  if (countsByName(d) && name.length < 2) return { field: 'name', message: 'Use at least 2 letters' };
  if (d.unit === 'COUNT' && (d.word?.trim().length ?? 0) > WORD_MAX) return { field: 'word', message: `Keep it to ${WORD_MAX} characters` };
  if (d.unit === 'PRAYERS' && d.prayers.length === 0) return { field: 'prayers', message: 'Choose at least one prayer' };
  if (d.unit === 'STEPS' && d.steps.length === 0) return { field: 'steps', message: 'Add at least one dhikr' };
  if (d.kind === 'PRAYERS') return null;
  return whenProblem(d);
}

/** Why it can't be on those days yet, or null. */
export function whenProblem(when: When): { field: 'days'; message: string } | null {
  if (when.month && !when.month.on.length) return { field: 'days', message: 'Choose at least one date' };
  if (!when.perWeek && !when.every && !when.month && when.days.length === 0) return { field: 'days', message: 'Choose at least one day' };
  return null;
}

/** Its own name goes on the list it is counted from. A list of adhkar counts each of its own instead. */
export const countsByName = (d: ItemDraft): boolean => !!d.newRef && d.unit !== 'STEPS' && LIST_OF[d.kind] !== undefined;

export const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ');

/** What the API is asked for: a list and the prayers are counted by how many there are. */
export function planOf(d: ItemDraft): Plan {
  const { days, ...when } = d.kind === 'PRAYERS' ? { days: [...d.days].sort((a, b) => a - b) } : whenOf(d);
  const word = d.unit === 'COUNT' && d.word ? cleanName(d.word) : '';
  if (d.unit === 'STEPS') return { unit: 'STEPS', target: d.steps.length, days, prayers: [], steps: d.steps, ...when };
  if (d.unit === 'PRAYERS') return { unit: 'PRAYERS', target: d.prayers.length, days, prayers: d.prayers, steps: [] };
  return { unit: d.unit, target: d.target, days, prayers: [], steps: [], ...when, ...(word ? { word } : null) };
}

export const samePlan = (a: Plan, b: Plan): boolean => JSON.stringify(a) === JSON.stringify(b);

export function createVars(d: ItemDraft, items: readonly RoutineItem[], startDate: Day, createdAt: string, onlyIn?: string): CreateItemVars {
  const spot = spotForNew(d.part, items);
  return {
    kind: d.kind,
    name: cleanName(d.name),
    refId: d.refId,
    part: d.part,
    ...planOf(d),
    startDate,
    ...(onlyIn ? { onlyIn } : null),
    ...(d.ibadah === undefined ? null : { ibadah: d.ibadah }),
    ...(spot ? { spot } : null),
    sortOrder: Math.max(-1, ...items.filter((i) => !i.archivedAt).map((i) => i.sortOrder)) + 1,
    createdAt,
  };
}

const PERIOD_WORDS: Record<Period, string> = { week: 'a week', fortnight: 'two weeks', month: 'a month', none: 'good' };

/** The goal that goes with trying it for a while: most of its days, so a hard day doesn't end it (kindTarget). */
export function periodGoal(d: Pick<ItemDraft, 'kind' | 'name' | 'period'> & When, itemId: string, startDate: Day, createdAt: string): CreateGoalVars | null {
  const length = PERIODS.find((p) => p.value === d.period)!.days;
  if (!length) return null;
  const endDate = shiftDay(startDate, length - 1);
  const planned = plannedDays({ ...whenOf(d), ...(d.days.length ? null : { days: [...EVERY_DAY] }) }, startDate, endDate, d.kind);
  if (planned === 0) return null;
  return { kind: 'KEEP', title: `${cleanName(d.name)} for ${PERIOD_WORDS[d.period]}`, itemIds: [itemId], unit: null, target: kindTarget(planned, d.kind), startDate, endDate, steps: [], createdAt };
}
