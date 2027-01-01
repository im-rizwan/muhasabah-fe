import { z } from 'zod';
import { addDays } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import type { ListName } from '../catalogue';
import { creditOf } from '../credit';
import { sameSize, sizeAlone } from '../gifts';
import { goalView, type GoalPlan } from '../goals';
import { present, put, without } from '../ledger';
import { plainText } from '../merge';
import { routineKind, routinePart, routineSpot } from '@/api/schemas';
import { spanOn } from '@/features/routine/credit';
import { UNITS_OF } from '@/features/routine/logic';
import type { RoutineSpot } from '@/api/schemas';
import type { GoalRecord, HabitRecord, MovedRow, PlanSize, RoutineKind, RoutineSpan, Tick, VersionItem } from '../record';
import { habitName, localId, MAX_TARGET, planFields, planOf, settled, uniqueIds, type Plan } from './plans';
import { homesOf, setVersionItem, versionIn } from './versions';
import { gone, made, notFound, ok, Refusal, route, wrong, type Route } from './answers';
import * as is from './checks';
import type { Desk } from './desk';
import { steady } from './steady';
import { listRow } from './rows';

/** The routine and its goals. */

/** More than anyone could hold on to; it only keeps a mistake from growing without end. */
const MAX_HABITS = 60;
/** With the ones taken out over the years. */
const MAX_KEPT_HABITS = 300;
const MAX_GOALS = 200;
/** As many as there can be beside the main routine (versions.ts). */
const MAX_IN = 20;
const MAX_GOAL_DAYS = 366;
const MAX_GOAL_HABITS = 20;

/** Written one after the other, at one press. */
const TOGETHER = 1000;

/** The list a habit's thing comes from. The prayers, Quran and the person's own words have none. */
const LIST_OF: Partial<Record<RoutineKind, ListName>> = { DHIKR: 'dhikr-types', OTHER_PRAYER: 'other-prayer-types', FASTING: 'fasting-types', CHARITY: 'charity-types', STUDY: 'islamic-study-subjects', MOVEMENT: 'fitness-activities', FOOD: 'nutrition-foods', CARE: 'fitrah-practices' };

// ── Checks ───────────────────────────────────────────────────────────────────

const newHabit = z.object({ kind: routineKind, name: habitName, refId: is.id.nullable().optional(), part: routinePart.optional(), startDate: is.loggedDay, onlyIn: is.id.optional(), ibadah: z.boolean().optional(), spot: routineSpot.optional(), ...planFields }).refine((b) => UNITS_OF[b.kind].includes(b.unit), { message: 'That unit does not fit this kind of routine', path: ['unit'] });
const habitChange = z.object({ name: habitName.optional(), refId: is.id.nullable().optional(), part: routinePart.optional(), ibadah: z.boolean().nullable().optional() });
const fromDay = z.object({ from: is.changeDay });
const order = z.object({ ids: z.array(is.id).min(1).max(100).refine((ids) => new Set(ids).size === ids.length, 'Each item can appear once'), spots: z.record(is.id, routineSpot).optional() });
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
    itemIds: z.array(is.id).min(1).max(MAX_GOAL_HABITS).refine((ids) => new Set(ids).size === ids.length, 'Each item can appear once').optional(),
    target: goalTarget.optional(),
    startDate: is.pastDay('startDate'),
    endDate: is.day('endDate').nullable().optional(),
    steps: z.array(z.object({ ...milestone, doneOn: is.pastDay('doneOn').nullable().default(null) })).max(30).refine(uniqueIds, 'Each milestone needs its own id').default([]),
  })
  .refine((b) => !b.endDate || b.endDate >= b.startDate, { message: 'endDate must be on or after startDate', path: ['endDate'] })
  .refine((b) => goalDays(b.startDate, b.endDate) <= MAX_GOAL_DAYS, { message: `A goal can run for at most ${MAX_GOAL_DAYS} days`, path: ['endDate'] })
  .transform((b) => ({ ...b, itemIds: b.itemIds ?? (b.itemId ? [b.itemId] : []) }))
  .refine((b) => b.kind === 'STEPS' || b.itemIds.length > 0, { message: 'Choose the routine item this goal is about', path: ['itemId'] })
  .refine((b) => b.kind === 'STEPS' || !!b.target, { message: 'Choose how much to aim for', path: ['target'] })
  .refine((b) => b.kind !== 'STEPS' || b.steps.length > 0, { message: 'Add at least one milestone', path: ['steps'] })
  .refine((b) => b.kind !== 'KEEP' || !b.endDate || (b.target ?? 0) <= goalDays(b.startDate, b.endDate), { message: 'There are fewer days than that before the end date', path: ['target'] });
const goalChange = z.object({
  movedFor: z.number().int().min(0).max(MAX_GOAL_DAYS).optional(),
  title: is.text(1, 120).optional(),
  target: goalTarget.optional(),
  endDate: is.day('endDate').nullable().optional(),
  // One sent without doneOn keeps the day it has
  steps: z.array(z.object({ ...milestone, doneOn: is.pastDay('doneOn').nullable().optional() })).min(1, 'Add at least one milestone').max(30).refine(uniqueIds, 'Each milestone needs its own id').optional(),
});

/** Clears the way for a plan from a day on: later spans go, the one under way ends the day before. */
const cutFrom = (spans: readonly RoutineSpan[], from: Day): RoutineSpan[] => spans.filter((s) => s.startDate < from).map((s) => (s.endDate === null || s.endDate >= from ? { ...s, endDate: addDays(from, -1) } : s));

const iso = (ms: number) => new Date(ms).toISOString();
/** `real`: the same habit with the other routines and excused days worked into its spans. */
const viewOf = (h: HabitRecord, real: HabitRecord, onlyIn: string | undefined) => ({
  id: h.id, kind: h.kind, name: h.name, refId: h.refId, part: h.part, sortOrder: h.order, archivedAt: h.archived === undefined ? null : iso(h.archived), createdAt: iso(h.at), spans: real.spans,
  ...(real.spans === h.spans ? null : { usual: h.spans[h.spans.length - 1]! }), ...(onlyIn ? { onlyIn } : null), ...(h.ibadah === undefined ? null : { ibadah: h.ibadah }), ...(h.spot ? { spot: h.spot } : null),
});
const full = () => wrong(`A routine can hold up to ${MAX_HABITS} things`, 'ROUTINE_FULL');
const prayersTwice = () => new Refusal(409, 'The five prayers are already in your routine', 'ROUTINE_PRAYERS_EXIST');
const planOfGoal = (g: GoalRecord): GoalPlan => ({ id: g.id, kind: g.kind, title: g.title, itemId: g.habit, ...(g.also ? { itemIds: [g.habit!, ...g.also] } : null), unit: g.unit, ...(g.word ? { word: g.word } : null), target: g.target, startDate: g.start, endDate: g.end, endedOn: g.ended, steps: g.steps, createdAt: iso(g.at) });

export function routineRoutes(desk: Desk): Route[] {
  const { ledger } = desk;
  const habitView = (h: HabitRecord) => viewOf(h, ledger.real(h), h.spans[h.spans.length - 1]!.endDate === null ? undefined : homesOf(desk, h.id)[0]?.id);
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
    if (kind === 'SKILL' ? refs.some((id) => id && !known.includes(id) && !ledger.skills.get(id)) : list && refs.some((id) => id && !known.includes(id) && !listRow(desk, list, id))) throw wrong('That list item was not found', 'ROUTINE_REF_NOT_FOUND');
  };
  const refsOf = (h: HabitRecord) => [h.refId, ...h.spans.flatMap((s) => s.steps.map((step) => step.refId))];
  const doneOn = (h: HabitRecord, day: Day) => {
    const record = ledger.days.get(day);
    return (creditOf(ledger.real(h), day, record, record?.ticks?.[h.id])?.amount ?? 0) > 0;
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
  /** With its last day where it was moved to (MovedRow). */
  const asMoved = (g: GoalRecord): GoalRecord => {
    const move = present(ledger.calendar.get('me')?.moved ?? []).find((m) => m.id === g.id && m.from === g.end);
    return move ? { ...g, end: move.end, movedFor: Math.max(g.movedFor ?? 0, move.days) } : g;
  };
  const move = (row: MovedRow) => {
    const record = ledger.calendar.get('me');
    ledger.calendar.set('me', { switches: [], excused: [], ...record, moved: put(record?.moved ?? [], row) });
  };
  const progress = (g: GoalRecord) => {
    const usual = [g.habit, ...(g.also ?? [])].flatMap((id) => (id === null ? [] : (ledger.habits.get(id) ?? [])));
    return goalView(planOfGoal(g), { usual, real: usual.map(ledger.real), calendar: ledger.when() }, ledger.days.get, iso(desk.now()).slice(0, 10));
  };
  const viewed = (kept: GoalRecord) => {
    const g = asMoved(kept);
    const { pausedDays = 0, ...view } = progress(g);
    const still = pausedDays - (g.movedFor ?? 0);
    return { ...view, ...(still > 0 ? { pausedDays: still } : null) };
  };
  const setGoal = (g: GoalRecord) => {
    ledger.goals.set(g.id, { ...g, changed: desk.now() });
    return viewed(goal(g.id));
  };

  return [
    route('GET /routine/items', {}, () => ok(inOrder().map(habitView), 'Routine retrieved successfully')),
    route('POST /routine/items', { body: newHabit }, ({ body, key }) => {
      const { kind, name, refId = null, part = 'ANY', startDate, onlyIn, ibadah, spot, ...sent } = body as z.infer<typeof newHabit>;
      const id = desk.newId(key);
      const already = key ? ledger.habits.get(id) : undefined;
      if (already) return made(habitView(already), 'Added to your routine');
      const plan = settled(kind, sent as Plan);
      refsKnown(kind, [refId, ...plan.steps.map((s) => s.refId)]);
      const others = active();
      if (others.length >= MAX_HABITS || ledger.habits.values().length >= MAX_KEPT_HABITS) throw full();
      if (kind === 'PRAYERS' && others.some((h) => h.kind === 'PRAYERS')) throw prayersTwice();
      const version = onlyIn ? versionIn(desk, onlyIn) : null;
      const now = desk.now();
      ledger.habits.set(id, { id, kind, name, refId: LIST_OF[kind] || kind === 'SKILL' ? refId : null, part, order: Math.max(-1, ...others.map((h) => h.order)) + 1, at: now, changed: now, spansAt: now, orderAt: now, ...(ibadah === undefined ? null : { ibadah }), ...(spot ? { spot, spotAt: now } : null), spans: [{ ...planOf(plan), startDate, endDate: version ? addDays(startDate, -1) : null }] });
      // Only in another routine: outside it an empty span keeps the size, for when it's wanted every day
      if (version) setVersionItem(desk, version, { id, at: now, changed: now, plan: planOf(plan), only: true }, startDate);
      return made(habitView(habit(id)), 'Added to your routine');
    }),
    route('PUT /routine/order', { body: order }, ({ body }) => {
      const before = inOrder();
      const named = (body.ids as string[]).filter((id) => ledger.habits.get(id));
      const spots = body.spots as Record<string, RoutineSpot> | undefined;
      // The whole order is one thing: every one of them gets the same moment, also where nothing changed, so two devices' orders are never mixed
      const when = Math.max(desk.now(), ...named.map((id) => Math.max(habit(id).orderAt, habit(id).spotAt ?? 0) + 1));
      [...named, ...before.map((h) => h.id).filter((id) => !named.includes(id))].forEach((id, i) => {
        const h = habit(id);
        if (spots && named.includes(id)) ledger.habits.set(id, { ...h, order: i, orderAt: when, ...(spots[id] ? { spot: spots[id], spotAt: when } : null) });
        else if (h.order !== i) ledger.habits.set(id, { ...h, order: i, orderAt: Math.max(desk.now(), h.orderAt + 1) });
      });
      return ok(inOrder().map(habitView), 'Routine order saved successfully');
    }),
    route('PUT /routine/items/{id}', { path: is.withId, body: habitChange }, ({ path, body }) => {
      const h = habit(path.id!);
      if (body.refId) refsKnown(h.kind, [body.refId], refsOf(h));
      return change(h.id, () => ({ ...h, name: body.name ?? h.name, part: body.part ?? h.part, refId: (LIST_OF[h.kind] || h.kind === 'SKILL') && body.refId !== undefined ? body.refId : h.refId, ...(body.ibadah === undefined ? null : { ibadah: body.ibadah ?? undefined }) }));
    }),
    route('PUT /routine/items/{id}/plan', { path: is.withId, body: z.object({ from: is.changeDay, ...planFields }) }, ({ path, body: { from, ...sent } }) => {
      const h = habit(path.id!);
      const plan = settled(h.kind, sent as Plan);
      if (!UNITS_OF[h.kind].includes(plan.unit)) throw wrong('That unit does not fit this kind of routine', 'ROUTINE_UNIT_MISMATCH');
      refsKnown(h.kind, plan.steps.map((s) => s.refId), refsOf(h));
      change(h.id, () => ({ ...inRoutine(h), spans: [...cutFrom(h.spans, from), { ...planOf(plan), startDate: from, endDate: null }] }));
      // Another size from this day on is what the person asked for, also where a day had one of its own
      for (const day of ledger.days.ids()) {
        const is = day >= from && ledger.days.get(day)?.sizes?.[h.id] && spanOn(ledger.planned(habit(h.id)), day);
        if (is) ledger.hold(h.id, day, sizeAlone(is), desk.now());
      }
      return ok(habitView(habit(h.id)), 'Routine item updated successfully');
    }),
    route('POST /routine/items/{id}/pause', { path: is.withId, body: fromDay }, steady(desk, ({ path, body }) => change(path.id!, (h) => paused(h, body.from)))),
    route('POST /routine/items/{id}/resume', { path: is.withId, body: fromDay }, steady(desk, ({ path, body }) => change(path.id!, (h) => resumed(inRoutine(h), body.from)))),
    route('POST /routine/items/{id}/archive', { path: is.withId, body: fromDay }, steady(desk, ({ path, body }) => {
      for (const v of ledger.versions.values()) if (v.items.some((i) => i.id === path.id && i.only && i.dropped === undefined)) setVersionItem(desk, v, null, body.from, path.id!);
      return change(path.id!, (h) => ({ ...paused(h, body.from), archived: h.archived ?? desk.now() }));
    })),
    route('POST /routine/items/{id}/unarchive', { path: is.withId, body: fromDay }, steady(desk, ({ path, body }) =>
      change(path.id!, (h) => {
        if (h.archived !== undefined) {
          const others = active();
          if (h.kind === 'PRAYERS' && others.some((o) => o.kind === 'PRAYERS')) throw prayersTwice();
          if (others.length >= MAX_HABITS) throw full();
        }
        // It wasn't in the main routine: it is there again in the ones it was in, not in one it had left before
        const [first, ...later] = h.spans;
        const gone = ledger.versions.values().flatMap((v) => v.items.filter((i) => i.id === h.id && i.only && i.plan && i.dropped !== undefined).map((i) => ({ v, i, when: i.dropped! })));
        const last = Math.max(0, ...gone.map((g) => g.when));
        const never = !later.length && first!.endDate !== null && first!.endDate < first!.startDate && ledger.versions.values().some((v) => v.items.some((i) => i.id === h.id && i.only && i.plan));
        // In the main one until then, its size there was ended with it
        const wasMain = h.archived !== undefined && Math.abs(h.archived - h.spansAt) < TOGETHER;
        const only = never || (!wasMain && h.archived !== undefined && Math.abs(h.archived - last) < TOGETHER);
        if (only) for (const { v, i, when } of gone) if (last - when < TOGETHER) setVersionItem(desk, v, { id: h.id, at: i.at, changed: desk.now(), plan: i.plan, only: true }, body.from);
        const { archived: _was, ...rest } = only ? h : resumed(h, body.from);
        return rest;
      })),
    ),
    // Which routines it is in: none of the others is the main one. It goes there at the size it has
    route('PUT /routine/items/{id}/routines', { path: is.withId, body: z.object({ from: is.changeDay, in: z.array(is.id).max(MAX_IN) }) }, steady(desk, ({ path, body }) => {
      const h = inRoutine(habit(path.id!));
      if (h.kind === 'PRAYERS') throw new Refusal(400, 'The five prayers are in your main routine', 'PRAYERS_IN_EVERY_VERSION');
      const to = [...new Set(body.in as string[])].map((id) => versionIn(desk, id));
      const homes = homesOf(desk, h.id);
      const span = h.spans[h.spans.length - 1]!;
      const has = (v: { items: readonly VersionItem[] }) => v.items.find((i) => i.id === h.id && i.dropped === undefined);
      const plan = planOf((span.endDate !== null && homes[0] && has(homes[0])?.plan) || span);
      for (const v of ledger.versions.values()) if (has(v) && !to.some((t) => t.id === v.id)) setVersionItem(desk, v, null, body.from, h.id);
      if (!to.length) return change(h.id, () => (span.endDate === null ? h : { ...h, spans: [...cutFrom(h.spans, body.from), { ...plan, startDate: body.from, endDate: null }] }));
      const now = desk.now();
      for (const v of to) if (!has(v)?.only) setVersionItem(desk, v, { id: h.id, at: now, changed: now, plan: has(v)?.plan ?? plan, only: true }, body.from);
      return change(h.id, () => paused(h, body.from));
    })),
    // Only something never ticked and with no goal is deleted (Undo of adding it); the rest is put away
    route('DELETE /routine/items/{id}', { path: is.withId }, ({ path }) => {
      const { id } = habit(path.id!);
      if (ledger.days.values().some((d) => d.ticks?.[id]) || ledger.goals.values().some((g) => g.habit === id || g.also?.includes(id))) throw new Refusal(409, 'This has days or goals on it. Take it out of your routine instead; its days are kept.', 'ITEM_IN_USE');
      ledger.habits.drop(id, desk.now());
      return gone;
    }),
    // What was ticked on a day, as a whole. With `raise` a day that already holds more keeps it
    route('PUT /routine/items/{id}/days/{date}', { path: dayPath, body: dayBody }, ({ path, body }) => {
      const h = habit(path.id!);
      const date = path.date!;
      if (h.kind === 'PRAYERS') throw wrong('The five prayers are logged as prayers, one by one', 'ROUTINE_PRAYERS_ARE_LOGGED');
      // The plan of that day, or the one it was settled at; for a day before it began or while paused, the nearest one
      const { spans } = ledger.real(h);
      const own = ledger.days.get(date)?.sizes?.[h.id]?.plan;
      const span: PlanSize & { versionId?: string } = spans.find((s) => s.startDate <= date && (s.endDate === null || s.endDate >= date)) ?? own ?? spans.find((s) => s.startDate > date) ?? spans[spans.length - 1] ?? h.spans[h.spans.length - 1]!;
      const { unit } = span;
      let tick: Tick = unit === 'STEPS' ? { unit, amount: 0, steps: [...new Set(body.steps as string[])] } : { unit, amount: body.amount, steps: [] };
      const was = ledger.days.get(date)?.ticks?.[h.id];
      if (body.raise && was && was.unit === unit) tick = { unit, amount: Math.max(was.amount, tick.amount), steps: [...new Set([...was.steps, ...tick.steps])] };
      // What the day asked: how much, of what, and in which routine
      tick = { ...tick, of: span.target, ...(span.word ? { word: span.word } : null), ...(span.versionId ? { version: span.versionId } : null) };
      const now = desk.now();
      const planned = spanOn(ledger.planned(h), date);
      ledger.tick(h.id, date, tick.amount === 0 && !tick.steps.length ? null : { ...tick, changed: now }, now);
      // The day has a size of its own (gifts.ts): it goes on in that
      if (spanOn({ spans }, date) && !(planned && sameSize(planned, span))) ledger.hold(h.id, date, sizeAlone(span), ledger.days.get(date)?.ticks?.[h.id]?.changed ?? now);
      return ok({ itemId: h.id, date, unit: tick.unit, amount: tick.amount, steps: tick.steps }, 'Day saved successfully');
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
      let word: string | undefined;
      const about = own ? [] : sent.itemIds.map(habit);
      if (sent.kind === 'REACH') {
        const sizes = about.map((h) => h.spans[h.spans.length - 1]!);
        ({ unit, word } = sizes[0]!);
        if (unit === 'STEPS' || unit === 'TIMES') throw wrong('A total needs something that is counted, such as pages or minutes', 'GOAL_NEEDS_AMOUNT');
        if (sizes.some((s) => s.unit !== unit || s.word !== word)) throw wrong('A total needs everything in it to be counted the same way', 'GOAL_UNITS_DIFFER');
      }
      const now = desk.now();
      const steps = own ? sent.steps : [];
      return made(
        setGoal({ id, kind: sent.kind, title: sent.title, habit: about[0]?.id ?? null, ...(about.length > 1 ? { also: about.slice(1).map((h) => h.id) } : null), unit, ...(word ? { word } : null), target: own ? steps.length : sent.target!, start: sent.startDate, end: sent.endDate ?? null, ended: null, steps, at: now, changed: now }),
        'Goal created successfully',
      );
    }),
    route('PUT /routine/goals/{id}', { path: is.withId, body: goalChange }, ({ path, body }) => {
      const sent = body as z.infer<typeof goalChange>;
      const kept = goal(path.id!);
      const g = asMoved(kept);
      const end = sent.endDate === undefined ? g.end : sent.endDate;
      if (end && end < g.start) throw wrong('The end date is before the start date', 'GOAL_ENDS_BEFORE_START');
      if (sent.endDate && goalDays(g.start, sent.endDate) > MAX_GOAL_DAYS) throw wrong(`A goal can run for at most ${MAX_GOAL_DAYS} days`, 'GOAL_TOO_LONG');
      const own = g.kind === 'STEPS';
      const target = own ? g.target : (sent.target ?? g.target);
      if (g.kind === 'KEEP' && end && target > goalDays(g.start, end)) throw wrong('There are fewer days than that before the end date', 'GOAL_TOO_FEW_DAYS');
      const now = desk.now();
      const was = ledger.calendar.get('me')?.moved?.find((m) => m.id === g.id);
      if (sent.movedFor && end && kept.end) {
        const before = g.movedFor ?? 0;
        // Never for more days than it stood still: asked twice, it is moved once
        const days = Math.max(before, Math.min(before + sent.movedFor, progress(g).pausedDays ?? 0));
        if (end !== g.end || days !== before) move({ id: g.id, at: was?.at ?? now, changed: Math.max(now, (was?.changed ?? 0) + 1), from: kept.end, end, days });
        return ok(viewed(kept), 'Goal updated successfully');
      }
      const steps = own && sent.steps ? sent.steps.map((s) => ({ ...s, doneOn: s.doneOn === undefined ? (g.steps.find((had) => had.id === s.id)?.doneOn ?? null) : s.doneOn })) : g.steps;
      const next: GoalRecord = { ...kept, title: sent.title ?? g.title, steps, target: own ? steps.length : target };
      // Another last day was chosen, so an earlier move is over: also when it is the day it was moved from
      if (end !== g.end) {
        next.end = end;
        if (g.movedFor) next.movedFor = g.movedFor;
        if (was && was.dropped === undefined) move({ ...was, changed: Math.max(now, was.changed + 1), dropped: Math.max(now, was.changed + 1) });
      }
      return ok(setGoal(next), 'Goal updated successfully');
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
