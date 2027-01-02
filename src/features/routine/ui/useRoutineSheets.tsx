import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type { RoutineItem, RoutinePart, RoutineSpot, RoutineVersion } from '@/api/routine';
import { trackingSummaryApi, trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import type { CustomItem } from '@/api/lists';
import { toast } from '@/components/ui/Toast';
import { habitReminders } from '@/features/reminders/habits';
import { useReminderSettings } from '@/features/reminders/settings';
import { setHabitReminder } from '@/features/reminders/shared';
import { useOfflineMutation } from '@/sync';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { longDay, shiftDay, today, type Day } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { amountsTo, type ByHand } from '@/features/today/by-hand';
import { forget } from '@/features/today/moved';
import { creditDay, entryOf, latestSpan, spanOn, type DayCredit } from '../credit';
import { cleanName, countsByName, draftOfItem, draftOfStarter, planOf, samePlan, type ItemDraft } from '../draft';
import { isPaused, isSimple, PART_THING, planWords, stopWords, type DayItem } from '../logic';
import { arrangementOf, keptFromBar, PART_AT, sequenceOf, spotsIn, step, type Sequence } from '../order';
import { placeWords } from '../order-words';
import {
  archiveItem,
  orderItems,
  pauseItem,
  planItem,
  removeGoal,
  removeItem,
  resumeItem,
  setDay,
  setInVersion,
  setRoutines,
  unarchiveItem,
  updateItem,
} from '../mutations';
import { useCalendar, useRoutine } from '../queries';
import type { Starter } from '../starters';
import { addsTo, alreadyThere, homesOf, itemIn, othersOn } from '../versions';
import { useAddFromDraft } from '../useAddFromDraft';
import { useDayForRoutine } from '../useDayForRoutine';
import { AddSheet } from './AddSheet';
import { ItemDaySheet, type DayTick } from './ItemDaySheet';
import { useDraftSheets } from './useDraftSheets';

type SheetName = 'add' | 'item' | 'ref' | 'step' | 'day';
const NOTHING: DayTick = { amount: 0, steps: [] };

/**
 * Everything the routine opens over a screen: ticking a thing or counting it
 * on a day, adding one, and changing its size, days or name. Used by Today,
 * a past day and the Routine section, so each works the same everywhere.
 *
 * `day` is the day being looked at, and `summary` what the server said of it
 * (undefined until it has). The lists the sheets choose from are read ahead, so they are there offline;
 * `onlyWhenOpen` leaves them until a sheet opens (a screen that seldom does).
 */
export function useRoutineSheets(day: Day, answer: DaySummary | undefined, { onlyWhenOpen = false } = {}) {
  const flow = useSheetFlow<SheetName>();
  const readLists = !onlyWhenOpen || flow.open !== null || flow.swapping;
  const resolve = useServerIds();
  const routine = useRoutine();
  const items = useMemo(() => routine.data ?? [], [routine.data]);
  const isToday = day === today();
  const summary = useDayForRoutine(day, answer);
  // A new size or a pause asks what is done today already, also from a page that shows another day
  const now = today();
  const todays = useQuery({
    queryKey: trackingSummaryKeys.day(now),
    queryFn: () => trackingSummaryApi.day(now),
    enabled: !(isToday && answer) && flow.open !== null,
  });
  const todayAnswer = (isToday ? answer : undefined) ?? todays.data;
  const todaySummary = useDayForRoutine(now, todayAnswer);

  const setDayM = useOfflineMutation(setDay);
  const fromDraft = useAddFromDraft();
  const updateItemM = useOfflineMutation(updateItem);
  const planItemM = useOfflineMutation(planItem);
  const pauseM = useOfflineMutation(pauseItem);
  const resumeM = useOfflineMutation(resumeItem);
  const archiveM = useOfflineMutation(archiveItem);
  const unarchiveM = useOfflineMutation(unarchiveItem);
  const removeM = useOfflineMutation(removeItem);
  const inVersionM = useOfflineMutation(setInVersion);
  const routinesM = useOfflineMutation(setRoutines);
  const removeGoalM = useOfflineMutation(removeGoal);
  const orderM = useOfflineMutation(orderItems);

  // ── A day ──────────────────────────────────────────────────────────────────

  function write(item: RoutineItem, credit: DayCredit, tick: DayTick) {
    const was = tickOf(item);
    const list = credit.span.unit === 'STEPS';
    // Only taking back lowers a day: one counted further on another device since it was read keeps that
    const raise = list ? tick.steps.length > 0 && was.steps.every((s) => tick.steps.includes(s)) : tick.amount > 0 && tick.amount >= was.amount;
    const elsewhere = list ? credit.steps.filter((s) => !was.steps.includes(s)) : [];
    const total = list ? new Set([...elsewhere, ...tick.steps]).size : credit.logged + tick.amount;
    setDayM.mutate({ itemId: resolve(item.id), date: day, amount: tick.amount, steps: tick.steps, unit: credit.span.unit, raise, total, kind: item.kind });
  }

  const tickOf = (item: RoutineItem): DayTick => {
    const entry = entryOf(summary, item.id);
    return entry ? { amount: entry.amount, steps: entry.steps } : NOTHING;
  };

  const [opened, setOpened] = useState<string | null>(null);
  const openedItem = opened ? (items.find((i) => resolve(i.id) === resolve(opened)) ?? null) : null;

  function openDay(item: RoutineItem) {
    setOpened(item.id);
    flow.show('day');
  }

  /**
   * A press on the circle: done, at the size it has; a press on a done one
   * takes that back. What was logged elsewhere isn't this circle's to clear,
   * so then it opens, and says where it came from.
   */
  function toggle({ item, credit }: DayItem) {
    const tick = tickOf(item);
    const own = credit.span.unit === 'STEPS' ? tick.steps.length : tick.amount;
    if (credit.kept) {
      if (own > 0 && credit.logged < credit.target) write(item, credit, NOTHING);
      else openDay(item);
      return;
    }
    write(item, credit, credit.span.unit === 'STEPS' ? { amount: 0, steps: credit.span.steps.map((s) => s.id) } : { amount: credit.target - credit.logged, steps: [] });
  }

  /** What a hand on its piece of the day can do: the same writes as its circle and its sheet make. */
  function byHand({ item, credit }: DayItem): ByHand {
    const { span, amount, logged, target, steps } = credit;
    const was = tickOf(item);
    const put = (tick: DayTick, before: DayTick) => {
      const list = span.unit === 'STEPS';
      const raise = list ? tick.steps.length > before.steps.length : tick.amount > before.amount;
      setDayM.mutate({ itemId: resolve(item.id), date: day, ...tick, unit: span.unit, raise, total: list ? new Set([...steps.filter((s) => !was.steps.includes(s)), ...tick.steps]).size : logged + tick.amount, kind: item.kind }, { toast: null });
    };
    const set = (tick: DayTick) => {
      put(tick, was);
      return () => put(was, tick);
    };
    if (span.unit === 'STEPS') {
      const elsewhere = steps.filter((s) => !was.steps.includes(s));
      const all = span.steps.map((s) => s.id);
      // Up goes on with the next ones of the list, down takes back the last
      const upTo = (n: number) => {
        let mine = all.filter((s) => was.steps.includes(s));
        const more = all.filter((s) => !steps.includes(s)).slice(0, Math.max(0, n - amount));
        mine = [...mine, ...more].slice(0, Math.max(0, n - elsewhere.length));
        return { amount: 0, steps: mine };
      };
      const counts = amountsTo(target, amount, elsewhere.length);
      return { stops: counts.map((n) => ({ part: n / target, words: stopWords(credit, n) })), at: counts.indexOf(amount), to: (k) => set(upTo(counts[k]!)) };
    }
    if (isSimple(span)) {
      const counts = logged ? [amount] : amount ? [0, amount] : [0, target];
      return { stops: counts.map((n) => ({ part: Math.min(1, n / target), words: n ? 'Done' : 'Not done' })), at: counts.indexOf(amount), to: (k) => set({ amount: Math.max(0, counts[k]! - logged), steps: [] }) };
    }
    // More than it asks stays as it is: a pull goes no further than the whole, and down from there
    const counts = amountsTo(Math.max(target, amount), amount, logged, span.unit === 'MINUTES' && target >= 15 ? 5 : 1);
    return {
      stops: counts.map((n) => ({ part: Math.min(1, n / target), words: stopWords(credit, n) })),
      at: counts.indexOf(amount),
      to: (k) => set({ amount: counts[k]! - logged, steps: [] }),
    };
  }

  // ── Adding and changing ────────────────────────────────────────────────────

  const calendar = useCalendar();
  /** What is on today beside the main routine. */
  const on = useMemo(() => othersOn(calendar.data, now), [calendar.data, now]);
  /** The other routine whose size is being changed, rather than the main one's. */
  const [within, setWithin] = useState<string | null>(null);
  /** The other routines that what is added or changed is in; none: the main one. */
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const versionOf = (id: string | null | undefined) => (id ? calendar.data?.versions.find((v) => resolve(v.id) === resolve(id)) : undefined);

  const { draft, setDraft, dhikrTypes, sheets: draftSheets } = useDraftSheets(flow, readLists);
  const editing = draft.id ? (items.find((i) => resolve(i.id) === draft.id) ?? null) : null;

  /** Done already today: a new size begins tomorrow, so what was done still counts. */
  const doneToday = !!editing && (creditDay(editing, now, todaySummary)?.amount ?? 0) > 0;
  /** Today couldn't be read (offline): it may be done, so tomorrow is the safe day to start. */
  const todayUnknown = !!editing && todayAnswer === undefined;
  const tomorrow = shiftDay(now, 1);
  const changeFrom = doneToday || todayUnknown ? tomorrow : now;
  const version = editing ? versionOf(within) : undefined;
  const isOnNow = (v: RoutineVersion) => on.some((o) => o.version.id === v.id);
  const only = !!version && !!editing && !!itemIn(version, editing.id)?.only;
  // The server keeps a day already done when something is paused, so that can start today
  const stopFrom = doneToday ? tomorrow : now;

  /** `to`: one of the others that it is for; else the main one. Where it goes can be changed on the way. */
  function add(to?: RoutineVersion) {
    setChosen(to ? [to.id] : []);
    setWithin(null);
    flow.show('add');
  }

  function choose(starter: Starter, lists: readonly CustomItem[]) {
    setDraft(draftOfStarter(starter, lists));
    flow.swap('item');
  }

  /** Changed where its size of today comes from: the main routine, or one beside it that asks for more. */
  function edit(item: RoutineItem) {
    const from = versionOf(spanOn(item, now)?.versionId) ?? homesOf(calendar.data, item)[0];
    if (from && item.kind !== 'PRAYERS' && !item.archivedAt) return editIn(item, from);
    editMain(item);
  }

  function editMain(item: RoutineItem) {
    setWithin(null);
    setChosen(homesOf(calendar.data, item).map((v) => v.id));
    open(draftOfItem(item));
  }

  function editIn(item: RoutineItem, v: RoutineVersion) {
    const there = itemIn(v, item.id);
    if (!there) return editMain(item);
    setWithin(v.id);
    setChosen(homesOf(calendar.data, item).map((x) => x.id));
    open(draftOfItem(item, there.plan ?? undefined));
  }

  function open(next: ItemDraft) {
    setDraft({ ...next, remind: reminderOf(next.id), remindChosen: true });
    if (flow.open) flow.swap('item');
    else flow.show('item');
  }

  const remindersOf = useReminderSettings((s) => s.userId);
  const reminderOf = (id: string | null) => (id ? (habitReminders(useReminderSettings.getState().settings.habits)[resolve(id)] ?? null) : null);
  /** Beside the item, and at once: it doesn't wait for tomorrow as a new size does. Answers with its Undo, or null when it is as it was. */
  function saveReminder(id: string, reminder: ItemDraft['remind']): (() => void) | null {
    const was = reminderOf(id);
    if (!remindersOf || reminder === undefined || JSON.stringify(was) === JSON.stringify(reminder)) return null;
    setHabitReminder(remindersOf, resolve(id), reminder);
    return () => setHabitReminder(remindersOf, resolve(id), was);
  }

  function saveItem() {
    flow.close();
    if (!editing) return saveNew();
    const id = resolve(editing.id);
    const homes = homesOf(calendar.data, editing);
    const before = draftOfItem(editing, (version && itemIn(version, editing.id)?.plan) ?? undefined);
    const moved = draft.ibadah !== before.ibadah;
    const words = { id, name: cleanName(draft.name), refId: draft.refId, part: draft.part, ...(moved ? { ibadah: draft.ibadah ?? null } : null) };
    // Of a thing of the main routine, another one changes only the size
    const wordsChanged = (!version || only) && (moved || countsByName(draft) || words.name !== before.name || words.refId !== before.refId || words.part !== before.part);
    const [plan, was] = [planOf(draft), planOf(before)];
    const planChanged = !samePlan(plan, was);
    const [ids, hadIds] = [chosen.map(resolve), homes.map((v) => resolve(v.id))];
    const goes = (!version || only) && editing.kind !== 'PRAYERS' && (ids.length !== hadIds.length || ids.some((i) => !hadIds.includes(i)));
    const undoReminder = !version || only ? saveReminder(editing.id, draft.remind) : null;
    if (!wordsChanged && !planChanged && !goes) {
      if (undoReminder) toast.show({ message: 'Changes saved', icon: 'check', action: 'Undo', onAction: undoReminder });
      return;
    }

    // One that is paused stays paused, at its new size; from tomorrow, so nothing done today is touched
    const paused = !editing.onlyIn && latestSpan(editing).endDate !== null;
    const isOn = version && !only ? isOnNow(version) : !homes.length || homes.some(isOnNow);
    const from = paused ? tomorrow : isOn ? changeFrom : now;
    // In each that had it at this very size it changes along: it is one thing
    const inEach = version && !only ? [version.id] : ids.length ? (goes ? ids : homes.filter((v) => v.id === version?.id || samePlan(planOf(draftOfItem(editing, itemIn(v, editing.id)?.plan ?? undefined)), was)).map((v) => v.id)) : [];
    type Options = Parameters<typeof planItemM.mutate>[1];
    const steps: ((options: Options) => void)[] = [];
    const back: (() => void)[] = undoReminder ? [undoReminder] : [];
    const ref = wordsChanged ? fromDraft.refOf(draft) : null;
    if (ref) {
      steps.push((o) => updateItemM.mutate({ ...words, refId: ref.refId }, o));
      back.push(() => {
        updateItemM.mutate({ id, name: before.name, refId: before.refId, part: before.part, ...(moved ? { ibadah: before.ibadah ?? null } : null) }, { toast: null });
        ref.undo?.();
      });
    }
    const setPlan = (p: typeof plan, which: readonly string[]) => (o: Options) => {
      if (which.length) which.forEach((v, n) => inVersionM.mutate({ id: resolve(v), itemId: id, from, plan: p }, n === which.length - 1 ? o : { toast: null }));
      else {
        planItemM.mutate({ id, from, ...p }, paused ? { toast: null } : o);
        if (paused) pauseM.mutate({ id, from }, o);
      }
    };
    if (goes) {
      steps.push((o) => routinesM.mutate({ id, from, in: ids, plan: was }, o));
      back.push(() => routinesM.mutate({ id, from, in: hadIds, plan: was }, { toast: null }));
    }
    if (planChanged) {
      steps.push(setPlan(plan, inEach));
      // Taken back before it goes back to where it was
      back.unshift(() => setPlan(was, inEach)({ toast: null }));
    }
    const later = (planChanged || goes) && !paused && from === tomorrow && isOn;
    const message = later ? (goes ? 'Saved. It starts tomorrow' : 'Saved. The new size starts tomorrow') : goes ? `“${words.name}” is in ${namesOf(ids)}` : 'Changes saved';
    // One toast for all of the writes, on the last of them
    steps.forEach((step_, n) => step_(n < steps.length - 1 ? { toast: null } : { toast: { message, offline: 'Changes saved', keepUndo: true, action: 'Undo', onAction: () => back.forEach((b) => b()) } }));
  }

  /** "Skin care and Tahajjud"; none: the main routine. */
  const namesOf = (ids: readonly string[]) => {
    const names = ids.flatMap((id) => versionOf(id)?.name ?? []);
    return names.length ? [names.slice(0, -1).join(', '), names[names.length - 1]].filter(Boolean).join(' and ') : 'your main routine';
  };

  function saveNew() {
    const start = today();
    const homes = chosen.map(resolve).filter((id) => versionOf(id));
    const name = cleanName(draft.name);
    const sizeIn = (i: RoutineItem) => homesOf(calendar.data, i).map((v) => itemIn(v, i.id)?.plan)[0];
    // One it has already, in another routine: it is there once, and asks for the larger of the two
    const there = alreadyThere(draft, items, sizeIn);
    const joins = there && (homes.length ? !homes.every((h) => versionOf(h)?.items.some((i) => resolve(i.itemId) === resolve(there.id))) : !!there.onlyIn);
    if (there && joins) {
      const id = resolve(there.id);
      const plan = planOf(draft);
      // A reminder chosen here is for the one it joins; what was only offered changes nothing there
      const undoReminder = draft.remindChosen ? saveReminder(there.id, draft.remind) : null;
      const fresh = homes.filter((h) => !versionOf(h)?.items.some((i) => resolve(i.itemId) === id));
      const options = {
        toast: {
          message: `“${there.name}” is in ${namesOf(homes)} too. It shows once`,
          action: 'Undo',
          onAction: () => {
            undoReminder?.();
            if (fresh.length) fresh.forEach((h) => inVersionM.mutate({ id: h, itemId: id, from: start, plan: 'SAME' }, { toast: null }));
            else pauseM.mutate({ id, from: start }, { toast: null });
          },
        },
      };
      if (fresh.length) fresh.forEach((h, n) => inVersionM.mutate({ id: h, itemId: id, from: start, plan }, n === fresh.length - 1 ? options : { toast: null }));
      else planItemM.mutate({ id, from: start, ...plan }, options);
      return;
    }
    const { itemId, goalId, undoRef } = fromDraft.add(homes.length ? { ...draft, period: 'none' } : draft, items, start, {
      onlyIn: homes[0],
      toast: {
        message: homes.length ? `“${name}” is in ${namesOf(homes)}` : `“${name}” is in your routine`,
        action: 'Undo',
        onAction: () => {
          if (goalId) removeGoalM.mutate({ id: goalId }, { toast: null });
          removeM.mutate({ id: itemId, from: start }, { toast: null });
          if (remindersOf) setHabitReminder(remindersOf, resolve(itemId), null);
          undoRef?.();
        },
      },
    });
    if (homes.length > 1) routinesM.mutate({ id: itemId, from: start, in: homes, plan: planOf(draft) }, { toast: null });
  }

  function pauseOrResume() {
    if (!editing) return;
    flow.close();
    const id = resolve(editing.id);
    if (isPaused(editing, today()) || latestSpan(editing).endDate !== null) {
      resumeM.mutate({ id, from: today() }, { toast: { message: `“${editing.name}” is back in your day` } });
      return;
    }
    const from = stopFrom;
    pauseM.mutate(
      { id, from },
      { toast: { message: `“${editing.name}” is paused. Its days are kept`, offline: `“${editing.name}” is paused`, keepUndo: true, action: 'Undo', onAction: () => resumeM.mutate({ id, from }, { toast: null }) } }
    );
  }

  function takeOut() {
    if (!editing) return;
    flow.close();
    const id = resolve(editing.id);
    const from = stopFrom;
    const homes = homesOf(calendar.data, editing);
    if (version && (!only || homes.length > 1)) {
      // It is somewhere else too, and stays there
      const was = itemIn(version, editing.id);
      const message = `“${editing.name}” is out of ${version.name}`;
      const v = resolve(version.id);
      const plan = was?.plan ? planOf(draftOfItem(editing, was.plan)) : null;
      inVersionM.mutate({ id: v, itemId: id, from, plan: 'SAME' }, { toast: { message, offline: message, keepUndo: true, action: 'Undo', onAction: () => inVersionM.mutate({ id: v, itemId: id, from, plan }, { toast: null }) } });
      return;
    }
    const wasPaused = latestSpan(editing).endDate !== null;
    archiveM.mutate(
      { id, from },
      {
        toast: {
          message: `“${editing.name}” is out of ${version ? version.name : 'your routine'}. Its days are kept`,
          offline: `“${editing.name}” is out of ${version ? version.name : 'your routine'}`,
          keepUndo: true,
          action: 'Undo',
          onAction: () => {
            unarchiveM.mutate({ id, from: wasPaused ? tomorrow : from }, { toast: null });
            // It was paused before: bringing it back would start it again
            if (wasPaused) pauseM.mutate({ id, from: tomorrow }, { toast: null });
            const there = only && version ? itemIn(version, editing.id)?.plan : null;
            if (there && version) inVersionM.mutate({ id: resolve(version.id), itemId: id, from, plan: planOf(draftOfItem(editing, there)) }, { toast: null });
          },
        },
      }
    );
  }

  // ── Its place ──────────────────────────────────────────────────────────────

  /** The main routine as the Routine page shows it. The five prayers are its landmarks, and no row of it. */
  const listed = useMemo(() => items.filter((i) => !i.archivedAt && i.kind !== 'PRAYERS' && !i.onlyIn && latestSpan(i).endDate === null), [items]);
  /** With what the others add today: all that can have a place on Today's bar. */
  const inDay = useMemo(() => [...listed, ...items.filter((i) => !i.archivedAt && i.onlyIn && on.some((o) => itemIn(o.version, i.id)?.only))], [listed, items, on]);
  /** The day from top to bottom, for every day. */
  const sequence = useMemo(() => sequenceOf(listed), [listed]);

  /** Puts the day in this order from now on. `id` is what was moved: one that belongs to a part of the day goes over to the part it is put in. Gives back what takes it back, to `before`. */
  function arrange(next: Sequence, id: string, before = sequence as Sequence, of: readonly RoutineItem[] = listed): { undo: () => void; part: Exclude<RoutinePart, 'ANY'> | null } {
    const item = of.find((i) => i.id === id);
    const spot = spotsIn(next).get(id);
    if (!item || !spot) return { undo: () => undefined, part: null };
    const part = item.part !== 'ANY' && PART_AT[spot] !== item.part ? PART_AT[spot] : null;
    const all = items.filter((i) => !i.archivedAt);
    const write = (order: Sequence, to: RoutinePart | null) => {
      const { ids, spots } = arrangementOf(order, all);
      if (to) updateItemM.mutate({ id: resolve(id), name: item.name, refId: item.refId, part: to }, { toast: null });
      orderM.mutate({ ids: ids.map(resolve), spots: Object.fromEntries(Object.entries(spots).map(([k, v]) => [resolve(k), v])) }, { toast: null });
    };
    write(next, part);
    // What was put elsewhere for today only gives way to the place it has every day
    const todays = forget(now, resolve(id));
    return {
      part,
      undo: () => {
        write(before, part && item.part);
        todays();
      },
    };
  }

  /** Dragged on the Routine page. Only what else changed with it is worth a word: its place is there to see. */
  function reorder(next: Sequence, id: string) {
    const { undo, part } = arrange(next, id);
    const name = listed.find((i) => i.id === id)?.name;
    if (part) toast.show({ message: `“${name}” is ${PART_THING[part]} now`, action: 'Undo', onAction: undo });
  }

  /** Put elsewhere on Today's bar, and wanted there every day. `bar` and `then`: the bar before and after, by the ids it has. */
  function keepPlace(id: string, bar: Sequence, then: Sequence): { spot: RoutineSpot; undo: () => void } | null {
    const mine = (key: string) => inDay.find((i) => resolve(i.id) === key)?.id ?? key;
    const kept = keptFromBar(inDay, bar.map(mine), then.map(mine), mine(id));
    return kept && { spot: kept.spot, undo: arrange(kept.sequence, mine(id), kept.before, inDay).undo };
  }

  const place = editing && !within ? sequence.indexOf(editing.id) : -1;

  function moveItem(way: -1 | 1) {
    if (!editing || place < 0) return;
    const { part } = arrange(step(sequence, editing.id, way), editing.id);
    // The sheet shows its part of the day too, and saving it must not put the old one back
    if (part) setDraft({ ...draft, part });
  }

  function bringBack(item: RoutineItem) {
    unarchiveM.mutate({ id: resolve(item.id), from: today() }, { toast: { message: `“${item.name}” is back in your routine` } });
  }

  // The day sheet keeps its item while it closes
  const credit = openedItem ? creditDay(openedItem, day, summary) : null;
  const sheets: ReactNode = (
    <>
      <AddSheet title={chosen.length ? `Add to ${versionOf(chosen[0])?.name ?? 'your routine'}` : undefined} readAhead={!onlyWhenOpen} visible={flow.is('add')} items={items} onChoose={choose} onClose={flow.close} onClosed={flow.onClosed} />
      {draftSheets({
        savedName: editing?.name ?? '',
        note: !editing || (version ? !isOnNow(version) : latestSpan(editing).endDate !== null) ? undefined : doneToday ? 'Today’s is done already, so a new size starts tomorrow.' : todayUnknown && todays.fetchStatus !== 'fetching' ? 'A new size starts tomorrow.' : undefined,
        place: place >= 0 ? { words: placeWords(sequence, sequence[place]!), up: place > 0, down: place < sequence.length - 1 } : undefined,
        onMove: moveItem,
        version: version && editing ? {
          name: version.name,
          only,
          main: only ? null : planWords(editing),
          adds: only || addsTo(editing, planOf(draft) as NonNullable<Parameters<typeof addsTo>[1]>),
          onMain: only ? undefined : () => editMain(editing),
          onTakeOut: takeOut,
        } : undefined,
        routines: calendar.data?.versions.length && draft.kind !== 'PRAYERS' && !(version && !only) && !(editing && !editing.onlyIn && latestSpan(editing).endDate !== null)
          ? { options: calendar.data.versions.map((v) => ({ id: v.id, name: v.name })), chosen: calendar.data.versions.filter((v) => chosen.some((c) => resolve(c) === resolve(v.id))).map((v) => v.id), onChange: setChosen }
          : undefined,
        onSave: saveItem,
        paused: !!editing && !editing.onlyIn && latestSpan(editing).endDate !== null,
        ...(version ? null : { ...(editing?.onlyIn ? null : { onPause: pauseOrResume }), onArchive: takeOut }),
      })}
      <ItemDaySheet
        // A sheet left open past midnight: its count goes to the day it was made on, and the new day starts afresh
        key={day}
        visible={flow.is('day')}
        item={openedItem}
        credit={credit}
        dayLabel={isToday ? 'Today' : longDay(day)}
        ticked={openedItem ? tickOf(openedItem) : NOTHING}
        arabicOf={(refId) => (refId ? (dhikrTypes.data?.find((t) => resolve(t.id) === resolve(refId))?.arabicText ?? null) : null)}
        onTick={(tick) => openedItem && credit && write(openedItem, credit, tick)}
        onEdit={() => openedItem && edit(openedItem)}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
    </>
  );

  return { items, known: routine.data !== undefined, routine, toggle, byHand, openDay, add, edit, editIn, bringBack, listed, inDay, sequence, reorder, keepPlace, sheets, calendar: calendar.data, on };
}

export type RoutineSheets = ReturnType<typeof useRoutineSheets>;
