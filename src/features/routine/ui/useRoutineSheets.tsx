import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type { RoutineItem } from '@/api/routine';
import { trackingSummaryApi, trackingSummaryKeys, type DaySummary } from '@/api/tracking-summary';
import type { CustomItem } from '@/api/lists';
import { useOfflineMutation } from '@/sync';
import { uuid } from '@/utils/uuid';
import { ChoiceSheet } from '@/features/growth/shared/ChoiceSheet';
import { useServerIds } from '@/features/growth/shared/useServerIds';
import { useList } from '@/features/lists/queries';
import { longDay, shiftDay, today, type Day } from '@/features/shared/dates';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import { creditDay, entryOf, latestSpan, type DayCredit } from '../credit';
import { createVars, draftOfItem, draftOfStarter, periodGoal, planOf, samePlan, type ItemDraft } from '../draft';
import { byPart, isPaused, type DayItem } from '../logic';
import {
  archiveItem,
  createGoal,
  createItem,
  orderItems,
  pauseItem,
  planItem,
  removeGoal,
  removeItem,
  resumeItem,
  setDay,
  unarchiveItem,
  updateItem,
} from '../mutations';
import { useRoutine } from '../queries';
import { anyWords, LIST_OF, STARTERS, type Starter } from '../starters';
import { useDayForRoutine } from '../useDayForRoutine';
import { AddSheet } from './AddSheet';
import { ItemDaySheet, type DayTick } from './ItemDaySheet';
import { ItemSheet, StepSheet, type StepDraft } from './ItemSheet';

type SheetName = 'add' | 'item' | 'ref' | 'step' | 'day';
const ANY = '';
const NOTHING: DayTick = { amount: 0, steps: [] };
const stamp = () => new Date().toISOString();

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
  const createItemM = useOfflineMutation(createItem);
  const updateItemM = useOfflineMutation(updateItem);
  const planItemM = useOfflineMutation(planItem);
  const pauseM = useOfflineMutation(pauseItem);
  const resumeM = useOfflineMutation(resumeItem);
  const archiveM = useOfflineMutation(archiveItem);
  const unarchiveM = useOfflineMutation(unarchiveItem);
  const removeM = useOfflineMutation(removeItem);
  const createGoalM = useOfflineMutation(createGoal);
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

  // ── Adding and changing ────────────────────────────────────────────────────

  const [draftState, setDraft] = useState<ItemDraft>(() => draftOfStarter(STARTERS[0]!));
  const draft = useMemo(
    () => ({ ...draftState, id: draftState.id && resolve(draftState.id), refId: draftState.refId && resolve(draftState.refId) }),
    [draftState, resolve]
  );
  const editing = draft.id ? (items.find((i) => resolve(i.id) === draft.id) ?? null) : null;
  const list = useList(LIST_OF[draft.kind] ?? 'dhikr-types', readLists);
  const dhikrTypes = useList('dhikr-types', readLists);
  const types = useMemo(() => (LIST_OF[draft.kind] ? (list.data ?? []) : []), [draft.kind, list.data]);
  const refName = draft.refId ? (types.find((t) => resolve(t.id) === draft.refId)?.name ?? null) : null;

  /** Done already today: a new size begins tomorrow, so what was done still counts. */
  const doneToday = !!editing && (creditDay(editing, now, todaySummary)?.amount ?? 0) > 0;
  /** Today couldn't be read (offline): it may be done, so tomorrow is the safe day to start. */
  const todayUnknown = !!editing && todayAnswer === undefined;
  const tomorrow = shiftDay(now, 1);
  const changeFrom = doneToday || todayUnknown ? tomorrow : now;
  // The server keeps a day already done when something is paused, so that can start today
  const stopFrom = doneToday ? tomorrow : now;

  function add() {
    flow.show('add');
  }

  function choose(starter: Starter, lists: readonly CustomItem[]) {
    setDraft(draftOfStarter(starter, lists));
    flow.swap('item');
  }

  function edit(item: RoutineItem) {
    setDraft(draftOfItem(item));
    if (flow.open) flow.swap('item');
    else flow.show('item');
  }

  function saveItem() {
    flow.close();
    if (!editing) {
      const start = today();
      const { clientId } = createItemM.mutate(createVars(draft, items, start, stamp()), {
        toast: {
          message: `“${draft.name.trim()}” is in your routine`,
          action: 'Undo',
          onAction: () => {
            if (goalId) removeGoalM.mutate({ id: goalId }, { toast: null });
            removeM.mutate({ id: clientId, from: start }, { toast: null });
          },
        },
      });
      const goal = periodGoal(draft, clientId, start, stamp());
      const goalId = goal ? createGoalM.mutate(goal, { toast: null }).clientId : null;
      return;
    }
    const id = resolve(editing.id);
    const before = draftOfItem(editing);
    const words = { id, name: draft.name.trim().replace(/\s+/g, ' '), refId: draft.refId, part: draft.part };
    const wordsChanged = words.name !== before.name || words.refId !== before.refId || words.part !== before.part;
    const plan = planOf(draft);
    const planChanged = !samePlan(plan, planOf(before));
    if (!wordsChanged && !planChanged) return;
    // One that is paused stays paused, at its new size; from tomorrow, so nothing done today is touched
    const paused = latestSpan(editing).endDate !== null;
    const from = paused ? tomorrow : changeFrom;
    const setPlan = (p: typeof plan, options: Parameters<typeof planItemM.mutate>[1]) => {
      planItemM.mutate({ id, from, ...p }, paused ? { toast: null } : options);
      if (paused) pauseM.mutate({ id, from }, options);
    };
    if (wordsChanged) updateItemM.mutate(words, { toast: null });
    const undo = () => {
      if (wordsChanged) updateItemM.mutate({ id, name: before.name, refId: before.refId, part: before.part }, { toast: null });
      if (planChanged) setPlan(planOf(before), { toast: null });
    };
    const later = planChanged && !paused && from === tomorrow;
    const toast = { message: later ? 'Saved. The new size starts tomorrow' : 'Changes saved', offline: 'Changes saved', keepUndo: true, action: 'Undo', onAction: undo };
    // One toast for all of the writes, on the last of them
    if (planChanged) setPlan(plan, { toast });
    else updateItemM.mutate(words, { toast });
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
    const wasPaused = latestSpan(editing).endDate !== null;
    archiveM.mutate(
      { id, from },
      {
        toast: {
          message: `“${editing.name}” is out of your routine. Its days are kept`,
          offline: `“${editing.name}” is out of your routine`,
          keepUndo: true,
          action: 'Undo',
          onAction: () => {
            unarchiveM.mutate({ id, from: wasPaused ? tomorrow : from }, { toast: null });
            // It was paused before: bringing it back would start it again
            if (wasPaused) pauseM.mutate({ id, from: tomorrow }, { toast: null });
          },
        },
      }
    );
  }

  // ── Its place ──────────────────────────────────────────────────────────────

  /** The things it stands among: those of the same part of the day, in their order. */
  const inOrder = useMemo(() => items.filter((i) => !i.archivedAt).sort(byPart), [items]);
  const among = editing ? inOrder.filter((i) => i.part === editing.part && latestSpan(i).endDate === null) : [];
  const place = editing ? among.findIndex((i) => i.id === editing.id) : -1;

  function moveItem(way: -1 | 1) {
    const other = among[place + way];
    if (!editing || !other) return;
    const ids = inOrder.map((i) => i.id);
    const [a, b] = [ids.indexOf(editing.id), ids.indexOf(other.id)];
    [ids[a], ids[b]] = [ids[b]!, ids[a]!];
    orderM.mutate({ ids: ids.map(resolve) }, { toast: null });
  }

  function bringBack(item: RoutineItem) {
    unarchiveM.mutate({ id: resolve(item.id), from: today() }, { toast: { message: `“${item.name}” is back in your routine` } });
  }

  // ── The list of adhkar ─────────────────────────────────────────────────────

  const [step, setStep] = useState<StepDraft>({ index: null, id: '', name: '', refId: null, count: 33 });
  const steps = draft.steps;
  const setSteps = (next: ItemDraft['steps']) => setDraft((d) => ({ ...d, steps: next }));

  function saveStep() {
    const row = { id: step.id, name: step.name.trim().replace(/\s+/g, ' '), count: step.count, refId: step.refId };
    setSteps(step.index === null ? [...steps, row] : steps.map((s, i) => (i === step.index ? row : s)));
    flow.swap('item');
  }

  function moveStep(way: -1 | 1) {
    if (step.index === null) return;
    const to = step.index + way;
    const next = [...steps];
    const [row] = next.splice(step.index, 1);
    next.splice(to, 0, row!);
    setSteps(next);
    setStep({ ...step, index: to });
  }

  // The day sheet keeps its item while it closes
  const credit = openedItem ? creditDay(openedItem, day, summary) : null;
  const sheets: ReactNode = (
    <>
      <AddSheet readAhead={!onlyWhenOpen} visible={flow.is('add')} items={items} onChoose={choose} onClose={flow.close} onClosed={flow.onClosed} />
      <ItemSheet
        visible={flow.is('item')}
        draft={draft}
        onDraft={setDraft}
        savedName={editing?.name ?? ''}
        refName={refName}
        note={!editing || latestSpan(editing).endDate !== null ? undefined : doneToday ? 'Today’s is done already, so a new size starts tomorrow.' : todayUnknown && todays.fetchStatus !== 'fetching' ? 'A new size starts tomorrow.' : undefined}
        place={place >= 0 && among.length > 1 ? { at: place + 1, of: among.length } : undefined}
        onMove={moveItem}
        onChooseRef={() => flow.swap('ref')}
        onAddStep={() => {
          setStep({ index: null, id: uuid(), name: '', refId: null, count: 33 });
          flow.swap('step');
        }}
        onEditStep={(index) => {
          setStep({ index, ...steps[index]! });
          flow.swap('step');
        }}
        onSave={saveItem}
        paused={!!editing && latestSpan(editing).endDate !== null}
        onPause={pauseOrResume}
        onArchive={takeOut}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <ChoiceSheet
        visible={flow.is('ref')}
        title="Counts by itself when you log"
        options={[
          { value: ANY, label: anyWords(draft) ?? 'Any' },
          ...types.filter((t) => !t.archivedAt || resolve(t.id) === draft.refId).map((t) => ({ value: resolve(t.id), label: t.name })),
        ]}
        value={draft.refId ?? ANY}
        onChoose={(id) => {
          setDraft((d) => ({ ...d, refId: id || null }));
          flow.swap('item');
        }}
        onClose={() => flow.swap('item')}
        onClosed={flow.onClosed}
      />
      <StepSheet
        visible={flow.is('step')}
        draft={step}
        onDraft={setStep}
        types={(dhikrTypes.data ?? []).filter((t) => !t.archivedAt || t.id === step.refId)}
        onSave={saveStep}
        onRemove={() => {
          setSteps(steps.filter((_, i) => i !== step.index));
          flow.swap('item');
        }}
        onMove={moveStep}
        canMove={{ up: (step.index ?? 0) > 0, down: step.index !== null && step.index < steps.length - 1 }}
        onClose={() => flow.swap('item')}
        onClosed={flow.onClosed}
      />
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

  return { items, known: routine.data !== undefined, routine, toggle, openDay, add, edit, bringBack, sheets };
}

export type RoutineSheets = ReturnType<typeof useRoutineSheets>;
