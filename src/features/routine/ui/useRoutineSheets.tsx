import { useMemo, useState, type ReactNode } from 'react';
import type { RoutineItem } from '@/api/routine';
import type { DaySummary } from '@/api/tracking-summary';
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
import { isPaused, type DayItem } from '../logic';
import {
  archiveItem,
  createGoal,
  createItem,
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
import { ANY_OF, LIST_OF, STARTERS, type Starter } from '../starters';
import { AddSheet } from './AddSheet';
import { ItemDaySheet, type DayTick } from './ItemDaySheet';
import { ItemSheet, StepSheet, type StepDraft } from './ItemSheet';

type SheetName = 'add' | 'item' | 'ref' | 'step' | 'day';
const ANY = '';
const NOTHING: DayTick = { amount: 0, steps: [] };
const now = () => new Date().toISOString();

/**
 * Everything the routine opens over a screen: ticking a thing or counting it
 * on a day, adding one, and changing its size, days or name. Used by Today,
 * a past day and the Routine section, so each works the same everywhere.
 *
 * `day` is the day being looked at, and `summary` what is known of it. The
 * lists the sheets choose from are read ahead, so they are there offline;
 * `onlyWhenOpen` leaves them until a sheet opens (a screen that seldom does).
 */
export function useRoutineSheets(day: Day, summary: DaySummary | undefined, { onlyWhenOpen = false } = {}) {
  const flow = useSheetFlow<SheetName>();
  const readLists = !onlyWhenOpen || flow.open !== null || flow.swapping;
  const resolve = useServerIds();
  const routine = useRoutine();
  const items = useMemo(() => routine.data ?? [], [routine.data]);
  const isToday = day === today();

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

  // ── A day ──────────────────────────────────────────────────────────────────

  function write(item: RoutineItem, credit: DayCredit, tick: DayTick) {
    setDayM.mutate({ itemId: resolve(item.id), date: day, amount: tick.amount, steps: tick.steps, unit: credit.span.unit, kind: item.kind });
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
  const doneToday = !!editing && (creditDay(editing, today(), isToday ? summary : undefined)?.amount ?? 0) > 0;
  const changeFrom = doneToday ? shiftDay(today(), 1) : today();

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
      const { clientId } = createItemM.mutate(createVars(draft, items, start, now()), {
        toast: {
          message: `“${draft.name.trim()}” is in your routine`,
          action: 'Undo',
          onAction: () => {
            if (goalId) removeGoalM.mutate({ id: goalId }, { toast: null });
            removeM.mutate({ id: clientId, from: start }, { toast: null });
          },
        },
      });
      const goal = periodGoal(draft, clientId, start, now());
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
    const from = changeFrom;
    if (wordsChanged) updateItemM.mutate(words, { toast: null });
    const undo = () => {
      if (wordsChanged) updateItemM.mutate({ id, name: before.name, refId: before.refId, part: before.part }, { toast: null });
      if (planChanged) planItemM.mutate({ id, from, ...planOf(before) }, { toast: null });
    };
    const toast = { message: planChanged && doneToday ? 'Saved. The new size starts tomorrow' : 'Changes saved', offline: 'Changes saved', keepUndo: true, action: 'Undo', onAction: undo };
    // One toast for both writes, on the last of them
    if (planChanged) planItemM.mutate({ id, from, ...plan }, { toast });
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
    const from = changeFrom;
    pauseM.mutate(
      { id, from },
      { toast: { message: `“${editing.name}” is paused. Its days are kept`, offline: `“${editing.name}” is paused`, keepUndo: true, action: 'Undo', onAction: () => resumeM.mutate({ id, from }, { toast: null }) } }
    );
  }

  function takeOut() {
    if (!editing) return;
    flow.close();
    const id = resolve(editing.id);
    const from = changeFrom;
    archiveM.mutate(
      { id, from },
      {
        toast: {
          message: `“${editing.name}” is out of your routine. Its days are kept`,
          offline: `“${editing.name}” is out of your routine`,
          keepUndo: true,
          action: 'Undo',
          onAction: () => unarchiveM.mutate({ id, from }, { toast: null }),
        },
      }
    );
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
        note={doneToday ? 'Today’s is done already, so a new size starts tomorrow.' : undefined}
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
          { value: ANY, label: ANY_OF[draft.kind] ?? 'Any' },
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
