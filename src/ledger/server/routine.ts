import { z } from 'zod';
import { addDays } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import type { ListName } from '../catalogue';
import { creditOf } from '../credit';
import { goalView, type GoalPlan } from '../goals';
import { without } from '../ledger';
import { plainText } from '../merge';
import type { GoalRecord, HabitRecord, RoutineKind, RoutineSpan, Tick } from '../record';
import { gone, made, notFound, ok, Refusal, route, wrong, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';
import { listRow } from './rows';

/** The routine and its goals. */

/** More than anyone could hold on to; it only keeps a mistake from growing without end. */
const MAX_HABITS = 60;
/** With the ones taken out over the years. */
const MAX_KEPT_HABITS = 300;
const MAX_GOALS = 200;
const MAX_GOAL_DAYS = 366;
const MAX_TARGET = 100_000;

const KINDS = ['PRAYERS', 'QURAN', 'DHIKR', 'OTHER_PRAYER', 'FASTING', 'CHARITY', 'STUDY', 'MOVEMENT', 'CUSTOM'] as const;
const UNITS = ['PRAYERS', 'VERSES', 'PAGES', 'MINUTES', 'COUNT', 'RAKAHS', 'STEPS', 'TIMES'] as const;
const PARTS = ['MORNING', 'DAY', 'EVENING', 'ANY'] as const;
const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] as const;
const UNITS_OF: Record<RoutineKind, readonly (typeof UNITS)[number][]> = {
  PRAYERS: ['PRAYERS'],
  QURAN: ['PAGES', 'VERSES', 'MINUTES', 'TIMES'],
  DHIKR: ['COUNT', 'STEPS', 'TIMES'],
  OTHER_PRAYER: ['RAKAHS', 'TIMES'],
  FASTING: ['TIMES'],
  CHARITY: ['TIMES'],
  STUDY: ['MINUTES', 'TIMES'],
  MOVEMENT: ['MINUTES', 'TIMES'],
  CUSTOM: ['TIMES', 'MINUTES', 'COUNT', 'PAGES'],
};
/** The list a habit's thing comes from. The prayers, Quran and the person's own words have none. */
const LIST_OF: Partial<Record<RoutineKind, ListName>> = { DHIKR: 'dhikr-types', OTHER_PRAYER: 'other-prayer-types', FASTING: 'fasting-types', CHARITY: 'charity-types', STUDY: 'islamic-study-subjects', MOVEMENT: 'fitness-activities' };

// ── Checks ───────────────────────────────────────────────────────────────────

const localId = z.string().trim().min(1).max(64);
const uniqueIds = (rows: { id: string }[]) => new Set(rows.map((r) => r.id)).size === rows.length;
const habitName = is.text(1, 80);
const planFields = {
  unit: z.enum(UNITS),
  target: z.number().int().min(1).max(MAX_TARGET),
  days: z
    .array(z.number().int().min(0).max(6))
    .min(1, 'Choose at least one day')
    .max(7)
    .default([0, 1, 2, 3, 4, 5, 6])
    .transform((d) => [...new Set(d)].sort((a, b) => a - b)),
  prayers: z
    .array(z.enum(FIVE))
    .max(5)
    .default([])
    .transform((p) => FIVE.filter((x) => p.includes(x))),
  steps: z
    .array(z.object({ id: localId, name: habitName, count: z.number().int().min(1).max(MAX_TARGET), refId: is.id.nullable().default(null) }))
    .max(20)
    .refine(uniqueIds, 'Each step needs its own id')
    .default([]),
};
const newHabit = z.object({ kind: z.enum(KINDS), name: habitName, refId: is.id.nullable().optional(), part: z.enum(PARTS).optional(), startDate: is.loggedDay, ...planFields }).refine((b) => UNITS_OF[b.kind].includes(b.unit), { message: 'That unit does not fit this kind of routine', path: ['unit'] });
const habitChange = z.object({ name: habitName.optional(), refId: is.id.nullable().optional(), part: z.enum(PARTS).optional() });
const fromDay = z.object({ from: is.changeDay });
const order = z.object({ ids: z.array(is.id).min(1).max(100).refine((ids) => new Set(ids).size === ids.length, 'Each item can appear once') });
const dayPath = z.object({ id: is.id, date: is.loggedDay });
const dayBody = z.object({ amount: z.number().int().min(0).max(MAX_TARGET).default(0), steps: z.array(localId).max(20).default([]), raise: z.boolean().default(false) });

const milestone = { id: localId, title: is.text(1, 120) };
const goalTarget = z.number().int().min(1).max(10_000_000);
const goalDays = (start: Day, end: Day | null | undefined) => (end ? (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1 : 0);
const newGoal = z
  .object({
    kind: z.enum(['KEEP', 'REACH', 'STEPS']),
    title: is.text(1, 120),
    itemId: is.id.optional(),
    target: goalTarget.optional(),
    startDate: is.pastDay('startDate'),
    endDate: is.day('endDate').nullable().optional(),
    steps: z.array(z.object({ ...milestone, doneOn: is.pastDay('doneOn').nullable().default(null) })).max(30).refine(uniqueIds, 'Each milestone needs its own id').default([]),
  })
  .refine((b) => !b.endDate || b.endDate >= b.startDate, { message: 'endDate must be on or after startDate', path: ['endDate'] })
  .refine((b) => goalDays(b.startDate, b.endDate) <= MAX_GOAL_DAYS, { message: `A goal can run for at most ${MAX_GOAL_DAYS} days`, path: ['endDate'] })
  .refine((b) => b.kind === 'STEPS' || !!b.itemId, { message: 'Choose the routine item this goal is about', path: ['itemId'] })
  .refine((b) => b.kind === 'STEPS' || !!b.target, { message: 'Choose how much to aim for', path: ['target'] })
  .refine((b) => b.kind !== 'STEPS' || b.steps.length > 0, { message: 'Add at least one milestone', path: ['steps'] })
  .refine((b) => b.kind !== 'KEEP' || !b.endDate || (b.target ?? 0) <= goalDays(b.startDate, b.endDate), { message: 'There are fewer days than that before the end date', path: ['target'] });
const goalChange = z.object({
  title: is.text(1, 120).optional(),
  target: goalTarget.optional(),
  endDate: is.day('endDate').nullable().optional(),
  // One sent without doneOn keeps the day it has
  steps: z.array(z.object({ ...milestone, doneOn: is.pastDay('doneOn').nullable().optional() })).min(1, 'Add at least one milestone').max(30).refine(uniqueIds, 'Each milestone needs its own id').optional(),
});

// ── What a plan says ─────────────────────────────────────────────────────────

type Plan = Omit<RoutineSpan, 'startDate' | 'endDate'>;
const planOf = ({ unit, target, days, prayers, steps }: Plan): Plan => ({ unit, target, days, prayers, steps });

/** Makes a plan agree with itself: the prayers count by how many were chosen, a list by its steps. */
function settled(kind: RoutineKind, plan: Plan): Plan {
  if (kind === 'PRAYERS') {
    if (!plan.prayers.length) throw wrong('Choose at least one prayer', 'ROUTINE_PRAYERS_REQUIRED');
    return { ...plan, unit: 'PRAYERS', target: plan.prayers.length, steps: [] };
  }
  if (plan.unit === 'STEPS') {
    if (!plan.steps.length) throw wrong('Add at least one step', 'ROUTINE_STEPS_REQUIRED');
    return { ...plan, target: plan.steps.length, prayers: [] };
  }
  return { ...plan, prayers: [], steps: [] };
}

/** Clears the way for a plan from a day on: later spans go, the one under way ends the day before. */
const cutFrom = (spans: readonly RoutineSpan[], from: Day): RoutineSpan[] => spans.filter((s) => s.startDate < from).map((s) => (s.endDate === null || s.endDate >= from ? { ...s, endDate: addDays(from, -1) } : s));

const iso = (ms: number) => new Date(ms).toISOString();
const habitView = (h: HabitRecord) => ({ id: h.id, kind: h.kind, name: h.name, refId: h.refId, part: h.part, sortOrder: h.order, archivedAt: h.archived === undefined ? null : iso(h.archived), createdAt: iso(h.at), spans: h.spans });
const full = () => wrong(`A routine can hold up to ${MAX_HABITS} things`, 'ROUTINE_FULL');
const prayersTwice = () => new Refusal(409, 'The five prayers are already in your routine', 'ROUTINE_PRAYERS_EXIST');
const planOfGoal = (g: GoalRecord): GoalPlan => ({ id: g.id, kind: g.kind, title: g.title, itemId: g.habit, unit: g.unit, target: g.target, startDate: g.start, endDate: g.end, endedOn: g.ended, steps: g.steps, createdAt: iso(g.at) });

export function routineRoutes(desk: Desk): Route[] {
  const { ledger } = desk;
  const inOrder = () => ledger.habits.values().sort((a, b) => a.order - b.order || a.at - b.at);
  const active = () => ledger.habits.values().filter((h) => h.archived === undefined);
  const habit = (id: string): HabitRecord => {
    const found = ledger.habits.get(id);
    if (!found) throw notFound('Routine item');
    return found;
  };
  /** Changes a habit and answers it. */
  const change = (id: string, by: (h: HabitRecord) => HabitRecord) => {
    const was = habit(id);
    const { spans, ...next } = by(was);
    const now = desk.now();
    // Its size has a time of its own, so only that changes with it
    const resized = spans !== was.spans;
    const other = plainText(next) !== plainText(without(was, 'spans'));
    ledger.habits.set(id, { ...next, spans, ...(resized ? { spansAt: Math.max(now, was.spansAt + 1) } : null), ...(other ? { changed: now } : null) });
    return ok(habitView(habit(id)), 'Routine item updated successfully');
  };
  const inRoutine = (h: HabitRecord): HabitRecord => {
    if (h.archived !== undefined) throw new Refusal(409, 'This was taken out of your routine. Bring it back first.', 'ROUTINE_ITEM_ARCHIVED');
    return h;
  };
  /** What a plan stands for must be in the person's lists. What it already stands for may have been deleted since, and stays. */
  const refsKnown = (kind: RoutineKind, refs: (string | null | undefined)[], known: readonly (string | null)[] = []) => {
    const list = LIST_OF[kind];
    if (list && refs.some((id) => id && !known.includes(id) && !listRow(desk, list, id))) throw wrong('That list item was not found', 'ROUTINE_REF_NOT_FOUND');
  };
  const refsOf = (h: HabitRecord) => [h.refId, ...h.spans.flatMap((s) => s.steps.map((step) => step.refId))];
  const doneOn = (h: HabitRecord, day: Day) => {
    const record = ledger.days.get(day);
    return (creditOf(h, day, record, record?.ticks?.[h.id])?.amount ?? 0) > 0;
  };
  /** Ends the plan the day before, or that day if something was done on it. */
  const paused = (h: HabitRecord, asked: Day): HabitRecord => {
    const from = doneOn(h, asked) ? addDays(asked, 1) : asked;
    const plan = h.spans[h.spans.length - 1];
    if (!plan || (plan.endDate !== null && plan.endDate < from)) return h;
    const spans = cutFrom(h.spans, from);
    // Paused on the day it began (or before): an empty span keeps the size for when it's taken up again
    if (plan.startDate >= from) spans.push({ ...planOf(plan), startDate: from, endDate: addDays(from, -1) });
    return { ...h, spans };
  };
  const resumed = (h: HabitRecord, from: Day): HabitRecord => {
    const plan = h.spans[h.spans.length - 1];
    return !plan || plan.endDate === null ? h : { ...h, spans: [...cutFrom(h.spans, from), { ...planOf(plan), startDate: from, endDate: null }] };
  };

  const goal = (id: string): GoalRecord => {
    const found = ledger.goals.get(id);
    if (!found) throw notFound('Goal');
    return found;
  };
  const viewed = (g: GoalRecord) => goalView(planOfGoal(g), g.habit === null ? undefined : ledger.habits.get(g.habit), ledger.days.get, iso(desk.now()).slice(0, 10));
  const setGoal = (g: GoalRecord) => {
    ledger.goals.set(g.id, { ...g, changed: desk.now() });
    return viewed(goal(g.id));
  };

  return [
    route('GET /routine/items', {}, () => ok(inOrder().map(habitView), 'Routine retrieved successfully')),
    route('POST /routine/items', { body: newHabit }, ({ body, key }) => {
      const { kind, name, refId = null, part = 'ANY', startDate, ...sent } = body as z.infer<typeof newHabit>;
      const id = desk.newId(key);
      const already = key ? ledger.habits.get(id) : undefined;
      if (already) return made(habitView(already), 'Added to your routine');
      const plan = settled(kind, sent as Plan);
      refsKnown(kind, [refId, ...plan.steps.map((s) => s.refId)]);
      const others = active();
      if (others.length >= MAX_HABITS || ledger.habits.values().length >= MAX_KEPT_HABITS) throw full();
      if (kind === 'PRAYERS' && others.some((h) => h.kind === 'PRAYERS')) throw prayersTwice();
      const now = desk.now();
      ledger.habits.set(id, { id, kind, name, refId: LIST_OF[kind] ? refId : null, part, order: Math.max(-1, ...others.map((h) => h.order)) + 1, at: now, changed: now, spansAt: now, orderAt: now, spans: [{ ...planOf(plan), startDate, endDate: null }] });
      return made(habitView(habit(id)), 'Added to your routine');
    }),
    route('PUT /routine/order', { body: order }, ({ body }) => {
      const before = inOrder();
      const named = (body.ids as string[]).filter((id) => ledger.habits.get(id));
      [...named, ...before.map((h) => h.id).filter((id) => !named.includes(id))].forEach((id, i) => {
        const h = habit(id);
        if (h.order !== i) ledger.habits.set(id, { ...h, order: i, orderAt: Math.max(desk.now(), h.orderAt + 1) });
      });
      return ok(inOrder().map(habitView), 'Routine order saved successfully');
    }),
    route('PUT /routine/items/{id}', { path: is.withId, body: habitChange }, ({ path, body }) => {
      const h = habit(path.id!);
      if (body.refId) refsKnown(h.kind, [body.refId], refsOf(h));
      return change(h.id, () => ({ ...h, name: body.name ?? h.name, part: body.part ?? h.part, refId: LIST_OF[h.kind] && body.refId !== undefined ? body.refId : h.refId }));
    }),
    route('PUT /routine/items/{id}/plan', { path: is.withId, body: z.object({ from: is.changeDay, ...planFields }) }, ({ path, body: { from, ...sent } }) => {
      const h = habit(path.id!);
      const plan = settled(h.kind, sent as Plan);
      if (!UNITS_OF[h.kind].includes(plan.unit)) throw wrong('That unit does not fit this kind of routine', 'ROUTINE_UNIT_MISMATCH');
      refsKnown(h.kind, plan.steps.map((s) => s.refId), refsOf(h));
      return change(h.id, () => ({ ...inRoutine(h), spans: [...cutFrom(h.spans, from), { ...planOf(plan), startDate: from, endDate: null }] }));
    }),
    route('POST /routine/items/{id}/pause', { path: is.withId, body: fromDay }, ({ path, body }) => change(path.id!, (h) => paused(h, body.from))),
    route('POST /routine/items/{id}/resume', { path: is.withId, body: fromDay }, ({ path, body }) => change(path.id!, (h) => resumed(inRoutine(h), body.from))),
    route('POST /routine/items/{id}/archive', { path: is.withId, body: fromDay }, ({ path, body }) => change(path.id!, (h) => ({ ...paused(h, body.from), archived: h.archived ?? desk.now() }))),
    route('POST /routine/items/{id}/unarchive', { path: is.withId, body: fromDay }, ({ path, body }) =>
      change(path.id!, (h) => {
        if (h.archived !== undefined) {
          const others = active();
          if (h.kind === 'PRAYERS' && others.some((o) => o.kind === 'PRAYERS')) throw prayersTwice();
          if (others.length >= MAX_HABITS) throw full();
        }
        const { archived: _was, ...rest } = resumed(h, body.from);
        return rest;
      }),
    ),
    // Only something never ticked and with no goal is deleted (Undo of adding it); the rest is put away
    route('DELETE /routine/items/{id}', { path: is.withId }, ({ path }) => {
      const { id } = habit(path.id!);
      if (ledger.days.values().some((d) => d.ticks?.[id]) || ledger.goals.values().some((g) => g.habit === id)) throw new Refusal(409, 'This has days or goals on it. Take it out of your routine instead; its days are kept.', 'ITEM_IN_USE');
      ledger.habits.drop(id, desk.now());
      return gone;
    }),
    // What was ticked on a day, as a whole. With `raise` a day that already holds more keeps it
    route('PUT /routine/items/{id}/days/{date}', { path: dayPath, body: dayBody }, ({ path, body }) => {
      const h = habit(path.id!);
      const date = path.date!;
      if (h.kind === 'PRAYERS') throw wrong('The five prayers are logged as prayers, one by one', 'ROUTINE_PRAYERS_ARE_LOGGED');
      // The plan of that day; for a day before it began or while paused, the nearest one
      const span = h.spans.find((s) => s.startDate <= date && (s.endDate === null || s.endDate >= date)) ?? h.spans.find((s) => s.startDate > date) ?? h.spans[h.spans.length - 1]!;
      const { unit } = span;
      let tick: Tick = unit === 'STEPS' ? { unit, amount: 0, steps: [...new Set(body.steps as string[])] } : { unit, amount: body.amount, steps: [] };
      const was = ledger.days.get(date)?.ticks?.[h.id];
      if (body.raise && was && was.unit === unit) tick = { unit, amount: Math.max(was.amount, tick.amount), steps: [...new Set([...was.steps, ...tick.steps])] };
      const now = desk.now();
      ledger.tick(h.id, date, tick.amount === 0 && !tick.steps.length ? null : { ...tick, changed: now }, now);
      return ok({ itemId: h.id, date, ...tick }, 'Day saved successfully');
    }),
    route('DELETE /routine/items/{id}/days/{date}', { path: dayPath }, ({ path }) => {
      ledger.tick(habit(path.id!).id, path.date!, null, desk.now());
      return gone;
    }),

    route('GET /routine/goals', {}, () => {
      const goals = ledger.goals.values().sort((a, b) => (a.start !== b.start ? (a.start < b.start ? 1 : -1) : b.at - a.at));
      return ok(goals.map(viewed), 'Goals retrieved successfully');
    }),
    route('POST /routine/goals', { body: newGoal }, ({ body, key }) => {
      const sent = body as z.infer<typeof newGoal>;
      const id = desk.newId(key);
      const already = key ? ledger.goals.get(id) : undefined;
      if (already) return made(viewed(already), 'Goal created successfully');
      if (ledger.goals.values().length >= MAX_GOALS) throw wrong('There are too many goals to add another', 'GOALS_FULL');
      const own = sent.kind === 'STEPS';
      let unit: GoalRecord['unit'] = null;
      if (!own) {
        const h = habit(sent.itemId!);
        if (sent.kind === 'REACH') {
          unit = h.spans[h.spans.length - 1]?.unit ?? null;
          if (!unit || unit === 'STEPS' || unit === 'TIMES') throw wrong('A total needs something that is counted, such as pages or minutes', 'GOAL_NEEDS_AMOUNT');
        }
      }
      const now = desk.now();
      const steps = own ? sent.steps : [];
      return made(
        setGoal({ id, kind: sent.kind, title: sent.title, habit: own ? null : sent.itemId!, unit, target: own ? steps.length : sent.target!, start: sent.startDate, end: sent.endDate ?? null, ended: null, steps, at: now, changed: now }),
        'Goal created successfully',
      );
    }),
    route('PUT /routine/goals/{id}', { path: is.withId, body: goalChange }, ({ path, body }) => {
      const sent = body as z.infer<typeof goalChange>;
      const g = goal(path.id!);
      const end = sent.endDate === undefined ? g.end : sent.endDate;
      if (end && end < g.start) throw wrong('The end date is before the start date', 'GOAL_ENDS_BEFORE_START');
      if (sent.endDate && goalDays(g.start, sent.endDate) > MAX_GOAL_DAYS) throw wrong(`A goal can run for at most ${MAX_GOAL_DAYS} days`, 'GOAL_TOO_LONG');
      const own = g.kind === 'STEPS';
      const target = own ? g.target : (sent.target ?? g.target);
      if (g.kind === 'KEEP' && end && target > goalDays(g.start, end)) throw wrong('There are fewer days than that before the end date', 'GOAL_TOO_FEW_DAYS');
      const steps = own && sent.steps ? sent.steps.map((s) => ({ ...s, doneOn: s.doneOn === undefined ? (g.steps.find((was) => was.id === s.id)?.doneOn ?? null) : s.doneOn })) : g.steps;
      return ok(setGoal({ ...g, title: sent.title ?? g.title, end: end ?? null, steps, target: own ? steps.length : target }), 'Goal updated successfully');
    }),
    route('PUT /routine/goals/{id}/end', { path: is.withId, body: z.object({ endedOn: is.pastDay('endedOn').nullable() }) }, ({ path, body }) => ok(setGoal({ ...goal(path.id!), ended: body.endedOn }), 'Goal updated successfully')),
    route('PUT /routine/goals/{id}/steps/{stepId}', { path: z.object({ id: is.id, stepId: localId }), body: z.object({ doneOn: is.loggedDay.nullable() }) }, ({ path, body }) => {
      const g = goal(path.id!);
      if (!g.steps.some((s) => s.id === path.stepId)) throw new Refusal(404, 'Milestone not found');
      return ok(setGoal({ ...g, steps: g.steps.map((s) => (s.id === path.stepId ? { ...s, doneOn: body.doneOn } : s)) }), 'Milestone saved successfully');
    }),
    route('DELETE /routine/goals/{id}', { path: is.withId }, ({ path }) => {
      ledger.goals.drop(goal(path.id!).id, desk.now());
      return gone;
    }),
  ];
}
