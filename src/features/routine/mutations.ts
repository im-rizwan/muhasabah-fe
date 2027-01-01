import type { QueryKey } from '@tanstack/react-query';
import { write } from '@/api/endpoint';
import { rhythmKeys } from '@/api/rhythm';
import { routineKeys, type ExcusedDays, type Goal, type GoalStep, type RoutineCalendar, type RoutineEntry, type RoutineItem, type RoutineKind, type RoutinePart, type RoutineSpan, type RoutineSpot, type RoutineUnit, type VersionKind } from '@/api/routine';
import { trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import { shiftDay, type Day } from '@/features/shared/dates';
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

/** Its usual size follows the change at once; what another routine makes of it comes with the answer. */
const usually = (item: RoutineItem): RoutineItem => (item.usual ? { ...item, usual: item.spans[item.spans.length - 1]! } : item);

/** What a routine change touches: the list, how far each goal has come, and Rhythm's numbers. */
const refresh = (): QueryKey[] => [routineKeys.items, routineKeys.goals, rhythmKeys.all];

/** What it asks for, as every write of a plan carries it. */
export type Plan = Pick<RoutineSpan, 'unit' | 'target' | 'days' | 'prayers' | 'steps' | 'perWeek' | 'word' | 'every' | 'month'>;

const sizeOf = ({ unit, target, days, prayers, steps, perWeek, word, every, month }: Plan): Plan => ({ unit, target, days, prayers, steps, ...(perWeek ? { perWeek } : null), ...(word ? { word } : null), ...(every ? { every } : null), ...(month ? { month } : null) });

const planBody = (p: Plan) => ({
  unit: p.unit,
  target: p.target,
  days: p.days,
  ...(p.prayers.length ? { prayers: p.prayers } : {}),
  ...(p.steps.length ? { steps: p.steps } : {}),
  ...(p.perWeek ? { perWeek: p.perWeek } : {}),
  ...(p.word ? { word: p.word } : {}),
  ...(p.every ? { every: p.every } : {}),
  ...(p.month ? { month: p.month } : {}),
});

// ── Items ─────────────────────────────────────────────────────────────────────

export interface CreateItemVars extends Plan {
  kind: RoutineKind;
  name: string;
  refId: string | null;
  part: RoutinePart;
  startDate: Day;
  sortOrder: number;
  /** Where it stands on Today, when the person said so. */
  ibadah?: boolean;
  /** Where it stands, in a routine that has been put in order. */
  spot?: RoutineSpot;
  /** Not in the main routine: asked while this other one is on. */
  onlyIn?: string;
  /** For the row shown before the server answers. */
  createdAt: string;
}

export const createItem = defineOfflineMutation<CreateItemVars, RoutineItem>({
  key: 'routine.item.create',
  request: (v, ctx) => ({
    ...write('POST /routine/items', {
      body: { kind: v.kind, name: v.name, ...(v.refId ? { refId: v.refId } : {}), part: v.part, startDate: v.startDate, ...(v.onlyIn ? { onlyIn: v.onlyIn } : {}), ...(v.ibadah === undefined ? {} : { ibadah: v.ibadah }), ...(v.spot ? { spot: v.spot } : {}), ...planBody(v) },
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
            ...(v.spot ? { spot: v.spot } : null),
            sortOrder: v.sortOrder,
            archivedAt: null,
            createdAt: v.createdAt,
            spans: [{ startDate: v.startDate, endDate: v.onlyIn ? shiftDay(v.startDate, -1) : null, ...sizeOf(v) }],
            ...(v.onlyIn ? { onlyIn: v.onlyIn } : null),
            ...(v.ibadah === undefined ? null : { ibadah: v.ibadah }),
          },
        ]),
    },
  ],
  invalidate: (v) => (v.onlyIn ? refreshAll() : refresh()),
});

export interface UpdateItemVars {
  id: string;
  name: string;
  refId: string | null;
  part: RoutinePart;
  /** Null: as the app takes it by itself. Not said: as it was. */
  ibadah?: boolean | null;
}

export const updateItem = defineOfflineMutation<UpdateItemVars, RoutineItem>({
  key: 'routine.item.update',
  request: ({ id, ...body }) => write('PUT /routine/items/{id}', { path: { id }, body }),
  optimistic: [{ queryKey: () => routineKeys.items, update: (old, v) => onItem(v.id, (i) => ({ ...i, name: v.name, refId: v.refId, part: v.part, ...(v.ibadah === undefined ? null : { ibadah: v.ibadah ?? undefined }) }))(old) }],
  invalidate: refresh,
});

/** Another size or other days, from a day on. */
export const planItem = defineOfflineMutation<Plan & { id: string; from: Day }, RoutineItem>({
  key: 'routine.item.plan',
  request: (v) => write('PUT /routine/items/{id}/plan', { path: { id: v.id }, body: { from: v.from, ...planBody(v) } }),
  optimistic: [
    {
      queryKey: () => routineKeys.items,
      update: (old, v) => onItem(v.id, (i) => usually({ ...i, spans: planFrom(i.spans, v.from, sizeOf(v)) }))(old),
    },
  ],
  invalidate: refresh,
});

/** The routines beside the main one that it is in, in place of the main one; none: it's in the main one. */
export const setRoutines = defineOfflineMutation<{ id: string; from: Day; in: string[]; /** At this size, where it wasn't yet. */ plan: Plan }, RoutineItem>({
  key: 'routine.item.routines',
  request: (v) => write('PUT /routine/items/{id}/routines', { path: { id: v.id }, body: { from: v.from, in: v.in } }),
  optimistic: [
    {
      queryKey: () => routineKeys.items,
      update: (old, v) =>
        onItem(v.id, ({ onlyIn: _was, ...i }) => (v.in.length ? { ...i, onlyIn: v.in[0]! } : usually({ ...i, spans: planFrom(i.spans, v.from, sizeOf(v.plan)) })))(old),
    },
    {
      queryKey: () => routineKeys.calendar,
      update: (old, v) =>
        calendar((c) => ({
          ...c,
          versions: c.versions.map((x) => {
            const was = x.items.find((i) => i.itemId === v.id);
            const rest = x.items.filter((i) => i.itemId !== v.id);
            return { ...x, items: v.in.includes(x.id) ? [...rest, { itemId: v.id, plan: was?.plan ?? sizeOf(v.plan), only: true }] : rest };
          }),
        }))(old),
    },
  ],
  invalidate: () => refreshAll(),
});

export interface FromVars {
  id: string;
  /** The first day it takes effect: tomorrow for a pause when today's is already done. */
  from: Day;
}

const spansFrom = (change: (spans: RoutineSpan[], from: Day) => RoutineSpan[], archivedAt?: (old: string | null) => string | null): OptimisticUpdate<FromVars>[] => [
  {
    queryKey: () => routineKeys.items,
    update: (old, v) => onItem(v.id, (i) => usually({ ...i, spans: change(i.spans, v.from), archivedAt: archivedAt ? archivedAt(i.archivedAt) : i.archivedAt }))(old),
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

export const orderItems = defineOfflineMutation<{ ids: string[]; spots?: Record<string, RoutineSpot> }, RoutineItem[]>({
  key: 'routine.order',
  request: (v) => write('PUT /routine/order', { body: { ids: v.ids, ...(v.spots ? { spots: v.spots } : {}) } }),
  optimistic: [
    {
      queryKey: () => routineKeys.items,
      update: (old, v) =>
        items(old, (list) => {
          const place = (i: RoutineItem) => (v.ids.includes(i.id) ? v.ids.indexOf(i.id) : v.ids.length + i.sortOrder);
          return [...list].sort((a, b) => place(a) - place(b)).map((i, at) => ({ ...i, sortOrder: at, ...(v.spots?.[i.id] ? { spot: v.spots[i.id] } : null) }));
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
  // The items too: a day keeps the size it was done at
  invalidate: (v) => [trackingSummaryKeys.day(v.date), routineKeys.items, routineKeys.goals, rhythmKeys.all],
});

// ── Goals ─────────────────────────────────────────────────────────────────────

export interface CreateGoalVars {
  kind: Goal['kind'];
  title: string;
  itemIds: string[];
  unit: RoutineUnit | null;
  word?: string;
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
  itemId: v.itemIds[0] ?? null,
  ...(v.itemIds.length > 1 ? { itemIds: v.itemIds } : null),
  ...(v.word ? { word: v.word } : null),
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
        ...(v.kind === 'STEPS' ? { steps: v.steps } : { itemIds: v.itemIds, target: v.target }),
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

/** Its last day is moved by the days it stood still. */
export const moveGoalEnd = defineOfflineMutation<{ id: string; endDate: Day; movedFor: number }, Goal>({
  key: 'routine.goal.move',
  request: ({ id, ...body }) => write('PUT /routine/goals/{id}', { path: { id }, body }),
  optimistic: [{ queryKey: () => routineKeys.goals, update: (old, v) => onGoal(v.id, ({ pausedDays: _paused, ...g }) => ({ ...g, endDate: v.endDate }))(old) }],
  invalidate: () => [routineKeys.goals],
});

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

// ── The other routines and excused days ─────────────────────────────────────────────────

/** They change what every day asks, so all that is counted is read again. */
const refreshAll = (): QueryKey[] => [routineKeys.calendar, ...refresh(), trackingSummaryKeys.all];
const calendar = (change: (c: RoutineCalendar) => RoutineCalendar) => (old: unknown): unknown => (old ? change(old as RoutineCalendar) : old);

export const createVersion = defineOfflineMutation<{ kind: VersionKind; name: string; createdAt: string }, RoutineCalendar>({
  key: 'routine.version.create',
  request: ({ kind, name }, ctx) => ({ ...write('POST /routine/versions', { body: { kind, name } }), clientId: ctx.clientId }),
  optimistic: [
    {
      queryKey: () => routineKeys.calendar,
      update: (old, v, ctx) => calendar((c) => ({ ...c, versions: [...c.versions.filter((x) => x.id !== ctx.clientId), { id: ctx.clientId, ...v, items: [] }] }))(old),
    },
  ],
  invalidate: () => [routineKeys.calendar],
});

export const renameVersion = defineOfflineMutation<{ id: string; name: string }, RoutineCalendar>({
  key: 'routine.version.rename',
  request: (v) => write('PUT /routine/versions/{id}', { path: { id: v.id }, body: { name: v.name } }),
  optimistic: [{ queryKey: () => routineKeys.calendar, update: (old, v) => calendar((c) => ({ ...c, versions: c.versions.map((x) => (x.id === v.id ? { ...x, name: v.name } : x)) }))(old) }],
  invalidate: () => [routineKeys.calendar],
});

/** `from`: the first day without it. */
export const removeVersion = defineOfflineMutation<{ id: string; from: Day }, RoutineCalendar>({
  key: 'routine.version.remove',
  request: (v) => write('DELETE /routine/versions/{id}', { path: { id: v.id }, body: { from: v.from } }),
  optimistic: [{ queryKey: () => routineKeys.calendar, update: (old, v) => calendar((c) => ({ ...c, versions: c.versions.filter((x) => x.id !== v.id) }))(old) }],
  invalidate: refreshAll,
});

/** What another routine asks of a habit, from a day on. 'SAME': it isn't in it. */
export const setInVersion = defineOfflineMutation<{ id: string; itemId: string; from: Day; plan: Plan | null | 'SAME' }, RoutineCalendar>({
  key: 'routine.version.item',
  request: ({ id, itemId, from, plan }) =>
    write('PUT /routine/versions/{id}/items/{itemId}', { path: { id, itemId }, body: plan === 'SAME' ? { as: 'SAME', from } : plan ? { as: 'OWN', from, ...planBody(plan) } : { as: 'OUT', from } }),
  optimistic: [
    {
      queryKey: () => routineKeys.calendar,
      update: (old, { id, itemId, plan }) =>
        calendar((c) => ({
          ...c,
          versions: c.versions.map((x) => {
            if (x.id !== id) return x;
            const was = x.items.find((i) => i.itemId === itemId);
            const rest = x.items.filter((i) => i.itemId !== itemId);
            return { ...x, items: plan === 'SAME' ? rest : [...rest, { itemId, plan, only: was?.only ?? false }] };
          }),
        }))(old),
    },
  ],
  invalidate: refreshAll,
});

/** No last day: until it's turned off. */
export const switchOn = defineOfflineMutation<{ versionId: string; startDate: Day; endDate: Day | null }, RoutineCalendar>({
  key: 'routine.switch.on',
  request: (body, ctx) => ({ ...write('POST /routine/switches', { body }), clientId: ctx.clientId }),
  optimistic: [{ queryKey: () => routineKeys.calendar, update: (old, v, ctx) => calendar((c) => ({ ...c, switches: [{ id: ctx.clientId, ...v }, ...c.switches.filter((s) => s.id !== ctx.clientId)] }))(old) }],
  invalidate: refreshAll,
});

/** Other days for it. A last day before its first takes it off. */
export const moveSwitch = defineOfflineMutation<{ id: string; startDate?: Day; endDate: Day | null }, RoutineCalendar>({
  key: 'routine.switch.move',
  request: ({ id, ...body }) => write('PUT /routine/switches/{id}', { path: { id }, body }),
  optimistic: [
    {
      queryKey: () => routineKeys.calendar,
      update: (old, { id, ...days }) => calendar((c) => ({ ...c, switches: c.switches.map((s) => (s.id === id ? { ...s, ...days } : s)).filter((s) => s.endDate === null || s.endDate >= s.startDate) }))(old),
    },
  ],
  invalidate: refreshAll,
});

export const startExcused = defineOfflineMutation<{ startDate: Day }, RoutineCalendar>({
  key: 'routine.excused.start',
  request: (body, ctx) => ({ ...write('POST /routine/excused', { body }), clientId: ctx.clientId }),
  optimistic: [
    { queryKey: () => routineKeys.calendar, update: (old, v, ctx) => calendar((c) => ({ ...c, excused: [...c.excused.filter((e) => e.id !== ctx.clientId), { id: ctx.clientId, startDate: v.startDate, endDate: null, wanted: false }] }))(old) },
  ],
  invalidate: refreshAll,
});

/** Their last day (one before the first takes them off), or that they are still wanted. */
export const changeExcused = defineOfflineMutation<{ id: string; endDate?: Day | null; wanted?: true; /** Taken off a moment ago: put back as they were. */ back?: ExcusedDays }, RoutineCalendar>({
  key: 'routine.excused.change',
  request: ({ id, back: _back, ...body }) => write('PUT /routine/excused/{id}', { path: { id }, body }),
  optimistic: [
    {
      queryKey: () => routineKeys.calendar,
      update: (old, { id, back, ...change }) => calendar((c) => ({ ...c, excused: (back && !c.excused.some((e) => e.id === id) ? [...c.excused, { ...back, id }] : c.excused).map((e) => (e.id === id ? { ...e, ...change } : e)).filter((e) => e.endDate === null || e.endDate >= e.startDate) }))(old),
    },
  ],
  invalidate: refreshAll,
});
