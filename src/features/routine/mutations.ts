import type { QueryKey } from '@tanstack/react-query';
import { write } from '@/api/endpoint';
import { rhythmKeys } from '@/api/rhythm';
import { routineKeys, type Goal, type GoalStep, type RoutineEntry, type RoutineItem, type RoutineKind, type RoutinePart, type RoutineSpan, type RoutineUnit } from '@/api/routine';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import type { Day } from '@/features/shared/dates';
import { defineOfflineMutation, type OptimisticUpdate } from '@/sync';
import { milestonesAt, pauseFrom, planFrom, resumeFrom } from './logic';

/**
 * Routine and goal writes. Days are set as a whole (PUT), so a tick sent twice
 * is still one tick; every change to a plan names the day it starts from, so a
 * change made offline takes effect on the day it was made.
 */

const items = (old: unknown, change: (list: RoutineItem[]) => RoutineItem[]): unknown => (Array.isArray(old) ? change(old as RoutineItem[]) : old);
const goals = (old: unknown, change: (list: Goal[]) => Goal[]): unknown => (Array.isArray(old) ? change(old as Goal[]) : old);
const onItem = (id: string, change: (item: RoutineItem) => RoutineItem) => (old: unknown) => items(old, (list) => list.map((i) => (i.id === id ? change(i) : i)));
const onGoal = (id: string, change: (goal: Goal) => Goal) => (old: unknown) => goals(old, (list) => list.map((g) => (g.id === id ? change(g) : g)));

/** What a routine change touches: the list, how far each goal has come, and Rhythm's numbers. */
const refresh = (): QueryKey[] => [routineKeys.items, routineKeys.goals, rhythmKeys.all];

/** What it asks for, as every write of a plan carries it. */
export type Plan = Pick<RoutineSpan, 'unit' | 'target' | 'days' | 'prayers' | 'steps'>;

const planBody = (p: Plan) => ({
  unit: p.unit,
  target: p.target,
  days: p.days,
  ...(p.prayers.length ? { prayers: p.prayers } : {}),
  ...(p.steps.length ? { steps: p.steps } : {}),
});

// ── Items ─────────────────────────────────────────────────────────────────────

export interface CreateItemVars extends Plan {
  kind: RoutineKind;
  name: string;
  refId: string | null;
  part: RoutinePart;
  startDate: Day;
  sortOrder: number;
  /** For the row shown before the server answers. */
  createdAt: string;
}

export const createItem = defineOfflineMutation<CreateItemVars, RoutineItem>({
  key: 'routine.item.create',
  request: (v, ctx) => ({
    ...write('POST /routine/items', {
      body: { kind: v.kind, name: v.name, ...(v.refId ? { refId: v.refId } : {}), part: v.part, startDate: v.startDate, ...planBody(v) },
    }),
    clientId: ctx.clientId,
  }),
  optimistic: [
    {
      queryKey: () => routineKeys.items,
      update: (old, v, ctx) =>
        items(old ?? [], (list) => [
          // Only one item can hold the five prayers: a copy already read back is replaced, not doubled
          ...list.filter((i) => i.id !== ctx.clientId && !(v.kind === 'PRAYERS' && i.kind === 'PRAYERS' && !i.archivedAt)),
          {
            id: ctx.clientId,
            kind: v.kind,
            name: v.name,
            refId: v.refId,
            part: v.part,
            sortOrder: v.sortOrder,
            archivedAt: null,
            createdAt: v.createdAt,
            spans: [{ startDate: v.startDate, endDate: null, unit: v.unit, target: v.target, days: v.days, prayers: v.prayers, steps: v.steps }],
          },
        ]),
    },
  ],
  invalidate: refresh,
});

export interface UpdateItemVars {
  id: string;
  name: string;
  refId: string | null;
  part: RoutinePart;
}

export const updateItem = defineOfflineMutation<UpdateItemVars, RoutineItem>({
  key: 'routine.item.update',
  request: ({ id, ...body }) => write('PUT /routine/items/{id}', { path: { id }, body }),
  optimistic: [{ queryKey: () => routineKeys.items, update: (old, v) => onItem(v.id, (i) => ({ ...i, name: v.name, refId: v.refId, part: v.part }))(old) }],
  invalidate: refresh,
});

/** Another size or other days, from a day on. */
export const planItem = defineOfflineMutation<Plan & { id: string; from: Day }, RoutineItem>({
  key: 'routine.item.plan',
  request: (v) => write('PUT /routine/items/{id}/plan', { path: { id: v.id }, body: { from: v.from, ...planBody(v) } }),
  optimistic: [
    {
      queryKey: () => routineKeys.items,
      update: (old, { id, from, unit, target, days, prayers, steps }) => onItem(id, (i) => ({ ...i, spans: planFrom(i.spans, from, { unit, target, days, prayers, steps }) }))(old),
    },
  ],
  invalidate: refresh,
});

export interface FromVars {
  id: string;
  /** The first day it takes effect: tomorrow for a pause when today's is already done. */
  from: Day;
}

const spansFrom = (change: (spans: RoutineSpan[], from: Day) => RoutineSpan[], archivedAt?: (old: string | null) => string | null): OptimisticUpdate<FromVars>[] => [
  {
    queryKey: () => routineKeys.items,
    update: (old, v) => onItem(v.id, (i) => ({ ...i, spans: change(i.spans, v.from), archivedAt: archivedAt ? archivedAt(i.archivedAt) : i.archivedAt }))(old),
  },
];

export const pauseItem = defineOfflineMutation<FromVars, RoutineItem>({
  key: 'routine.item.pause',
  request: (v) => write('POST /routine/items/{id}/pause', { path: { id: v.id }, body: { from: v.from } }),
  optimistic: spansFrom(pauseFrom),
  invalidate: refresh,
});

export const resumeItem = defineOfflineMutation<FromVars, RoutineItem>({
  key: 'routine.item.resume',
  request: (v) => write('POST /routine/items/{id}/resume', { path: { id: v.id }, body: { from: v.from } }),
  optimistic: spansFrom(resumeFrom),
  invalidate: refresh,
});

/** Out of the routine: its days and goals are kept. */
export const archiveItem = defineOfflineMutation<FromVars, RoutineItem>({
  key: 'routine.item.archive',
  request: (v) => write('POST /routine/items/{id}/archive', { path: { id: v.id }, body: { from: v.from } }),
  // Any date will do until the server's comes: only whether there is one is read
  optimistic: spansFrom(pauseFrom, (old) => old ?? '2000-01-01T00:00:00.000Z'),
  invalidate: refresh,
});

export const unarchiveItem = defineOfflineMutation<FromVars, RoutineItem>({
  key: 'routine.item.unarchive',
  request: (v) => write('POST /routine/items/{id}/unarchive', { path: { id: v.id }, body: { from: v.from } }),
  optimistic: spansFrom(resumeFrom, () => null),
  invalidate: refresh,
});

/** Added by mistake (Undo). One already ticked, on another device say, is taken out instead (409 ITEM_IN_USE). */
export const removeItem = defineOfflineMutation<FromVars>({
  key: 'routine.item.remove',
  request: (v) => write('DELETE /routine/items/{id}', { path: { id: v.id } }),
  optimistic: [{ queryKey: () => routineKeys.items, update: (old, v) => items(old, (list) => list.filter((i) => i.id !== v.id)) }],
  invalidate: refresh,
  onConflict: (error, { vars }) => (error.status === 409 ? write('POST /routine/items/{id}/archive', { path: { id: vars.id }, body: { from: vars.from } }) : null),
});

export const orderItems = defineOfflineMutation<{ ids: string[] }, RoutineItem[]>({
  key: 'routine.order',
  request: (v) => write('PUT /routine/order', { body: { ids: v.ids } }),
  optimistic: [
    {
      queryKey: () => routineKeys.items,
      update: (old, v) =>
        items(old, (list) => {
          const place = (i: RoutineItem) => (v.ids.includes(i.id) ? v.ids.indexOf(i.id) : v.ids.length + i.sortOrder);
          return [...list].sort((a, b) => place(a) - place(b)).map((i, at) => ({ ...i, sortOrder: at }));
        }),
    },
  ],
  invalidate: () => [routineKeys.items],
});

// ── Days ──────────────────────────────────────────────────────────────────────

export interface SetDayVars {
  itemId: string;
  date: Day;
  /** On top of what was logged elsewhere. 0 with no steps clears the day. */
  amount: number;
  unit: RoutineUnit;
  steps: string[];
  /** More than this device knew of: a day that holds more by now (counted on another device) keeps it. */
  raise: boolean;
  /** For Rhythm's calendar before the tick is sent: all that is done that day, what was logged elsewhere too. */
  total: number;
  kind: RoutineKind;
}

/** A tick, more of it, or taking it back: the day as it should be. */
export const setDay = defineOfflineMutation<SetDayVars, RoutineEntry>({
  key: 'routine.day.set',
  request: (v) => write('PUT /routine/items/{id}/days/{date}', { path: { id: v.itemId, date: v.date }, body: { amount: v.amount, steps: v.steps, ...(v.raise ? { raise: true } : {}) } }),
  optimistic: [
    {
      queryKey: (v) => trackingSummaryKeys.day(v.date),
      update: (old, v) => {
        const day = old as DaySummary | undefined;
        if (!day) return old;
        const others = (day.routine ?? []).filter((e) => e.itemId !== v.itemId);
        const empty = v.amount === 0 && v.steps.length === 0;
        return { ...day, routine: empty ? others : [...others, { itemId: v.itemId, date: v.date, amount: v.amount, unit: v.unit, steps: v.steps }] };
      },
    },
  ],
  invalidate: (v) => [trackingSummaryKeys.day(v.date), routineKeys.goals, rhythmKeys.all],
});

// ── Goals ─────────────────────────────────────────────────────────────────────

export interface CreateGoalVars {
  kind: Goal['kind'];
  title: string;
  itemId: string | null;
  unit: RoutineUnit | null;
  target: number;
  startDate: Day;
  endDate: Day | null;
  steps: GoalStep[];
  createdAt: string;
}

const goalRow = (v: CreateGoalVars, id: string): Goal => ({
  id,
  kind: v.kind,
  title: v.title,
  itemId: v.itemId,
  unit: v.unit,
  target: v.target,
  startDate: v.startDate,
  endDate: v.endDate,
  endedOn: null,
  steps: v.steps,
  createdAt: v.createdAt,
  ...progressOf(v),
});

/** What a goal's own steps say about it; a counted one starts at nothing until the server answers. */
function progressOf(v: Pick<Goal, 'kind' | 'steps' | 'target'>): Pick<Goal, 'value' | 'reachedOn' | 'milestones'> {
  if (v.kind !== 'STEPS') return { value: 0, reachedOn: null, milestones: milestonesAt(v.target).map((at) => ({ at, title: null, reachedOn: null })) };
  const done = v.steps.map((s) => s.doneOn);
  return {
    value: done.filter((d) => d !== null).length,
    reachedOn: done.every((d) => d !== null) ? ([...(done as Day[])].sort().pop() ?? null) : null,
    milestones: v.steps.map((s, i) => ({ at: i + 1, title: s.title, reachedOn: s.doneOn })),
  };
}

export const createGoal = defineOfflineMutation<CreateGoalVars, Goal>({
  key: 'routine.goal.create',
  request: (v, ctx) => ({
    ...write('POST /routine/goals', {
      body: {
        kind: v.kind,
        title: v.title,
        startDate: v.startDate,
        ...(v.endDate ? { endDate: v.endDate } : {}),
        ...(v.kind === 'STEPS' ? { steps: v.steps } : { itemId: v.itemId!, target: v.target }),
      },
    }),
    clientId: ctx.clientId,
  }),
  optimistic: [
    { queryKey: () => routineKeys.goals, update: (old, v, ctx) => goals(old ?? [], (list) => [goalRow(v, ctx.clientId), ...list.filter((g) => g.id !== ctx.clientId)]) },
  ],
  invalidate: () => [routineKeys.goals],
});

export interface UpdateGoalVars {
  id: string;
  kind: Goal['kind'];
  title: string;
  target: number;
  endDate: Day | null;
  steps: GoalStep[];
}

export const updateGoal = defineOfflineMutation<UpdateGoalVars, Goal>({
  key: 'routine.goal.update',
  request: (v) =>
    write('PUT /routine/goals/{id}', { path: { id: v.id }, body: { title: v.title, endDate: v.endDate, ...(v.kind === 'STEPS' ? { steps: v.steps } : { target: v.target }) } }),
  optimistic: [
    {
      queryKey: () => routineKeys.goals,
      update: (old, v) =>
        onGoal(v.id, (g) => {
          const next = { ...g, title: v.title, endDate: v.endDate };
          return v.kind === 'STEPS' ? { ...next, steps: v.steps, target: v.steps.length, ...progressOf(v) } : { ...next, target: v.target };
        })(old),
    },
  ],
  invalidate: () => [routineKeys.goals],
});

/** Letting a goal go, or taking it up again (null). */
export const endGoal = defineOfflineMutation<{ id: string; endedOn: Day | null }, Goal>({
  key: 'routine.goal.end',
  request: (v) => write('PUT /routine/goals/{id}/end', { path: { id: v.id }, body: { endedOn: v.endedOn } }),
  optimistic: [{ queryKey: () => routineKeys.goals, update: (old, v) => onGoal(v.id, (g) => ({ ...g, endedOn: v.endedOn }))(old) }],
  invalidate: () => [routineKeys.goals],
});

/** One of the person's own milestones, reached or not. */
export const setGoalStep = defineOfflineMutation<{ id: string; stepId: string; doneOn: Day | null }, Goal>({
  key: 'routine.goal.step',
  request: (v) => write('PUT /routine/goals/{id}/steps/{stepId}', { path: { id: v.id, stepId: v.stepId }, body: { doneOn: v.doneOn } }),
  optimistic: [
    {
      queryKey: () => routineKeys.goals,
      update: (old, v) =>
        onGoal(v.id, (g) => {
          const steps = g.steps.map((s) => (s.id === v.stepId ? { ...s, doneOn: v.doneOn } : s));
          return { ...g, steps, ...progressOf({ kind: 'STEPS', target: steps.length, steps }) };
        })(old),
    },
  ],
  invalidate: () => [routineKeys.goals],
});

export const removeGoal = defineOfflineMutation<{ id: string }>({
  key: 'routine.goal.remove',
  request: (v) => write('DELETE /routine/goals/{id}', { path: { id: v.id } }),
  optimistic: [{ queryKey: () => routineKeys.goals, update: (old, v) => goals(old, (list) => list.filter((g) => g.id !== v.id)) }],
  invalidate: () => [routineKeys.goals],
});
