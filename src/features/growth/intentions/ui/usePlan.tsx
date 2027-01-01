import { useMemo, useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import type { RadioOption } from '@/components/ui/RadioGroup';
import { toast } from '@/components/ui/Toast';
import type { Intention, IntentionHold, Task } from '@/api/intentions';
import { useOfflineMutation } from '@/sync';
import { ChoiceSheet } from '../../shared/ChoiceSheet';
import { useFirstLogDay } from '@/features/rhythm/queries';
import { DayPickerSheet } from '@/features/shared/DayPickerSheet';
import { shiftDay, today, type Day } from '@/features/shared/dates';
import type { ByHand } from '@/features/today/by-hand';
import { resolveId, useServerIds } from '../../shared/useServerIds';
import { useSheetFlow } from '@/features/shared/useSheetFlow';
import {
  holdCovers,
  holdRange,
  intentionDescription,
  newestTaskDay,
  oldestTaskDay,
  priorityId,
  priorityOf,
  rangeOf,
  refRow,
  spanOf,
  statusId,
  statusOf,
  usesOf,
  type DayRange,
} from '../logic';
import {
  archiveIntention,
  clearHold,
  clearTask,
  createHold,
  createIntention,
  createTask,
  removeIntention,
  renameIntention,
  unarchiveIntention,
  updateHold,
  updateTask,
  type HoldVars,
  type TaskVars,
} from '../mutations';
import { useEveryHold, useIntentions, useTaskPriorities, useTaskStatuses } from '../queries';
import { CarriedSheet, HoldSheet, IntentionSheet, NO_INTENTION, RestoreSheet, TaskSheet, type HoldDraft, type TaskDraft } from './IntentionSheets';

type SheetName = 'carried' | 'task' | 'taskDay' | 'taskIntention' | 'hold' | 'holdFirst' | 'holdLast' | 'intention' | 'restore';

/** Where a new intention goes once it's written: back into the hold being made, or nowhere. */
type After = 'hold' | null;

export const PLAN_TASKS = '/plan?section=tasks' as const;
export const tasksHref = (intentionId?: string) => (intentionId ? (`/plan/tasks?intention=${intentionId}` as const) : ('/plan/tasks' as const));
export const ALL_INTENTIONS_HREF = '/plan/intentions' as const;

const dayOf = (iso: string) => iso.slice(0, 10);
const NONE = '';

function emptyTask(day: Day, intention: Intention | null): TaskDraft {
  return {
    id: null,
    prevDate: null,
    title: '',
    date: day,
    intentionId: intention?.id ?? null,
    intentionName: intention?.name ?? null,
    status: 'todo',
    priority: 'normal',
    notes: '',
  };
}

/**
 * Everything page 11 opens over a screen: a task (add, open, mark
 * done from its circle, clear), holding an intention (new, edit, end it today, Pick dates), an
 * intention (write, reword, remove or archive) and bringing an archived one
 * back. Every write goes through the outbox with a toast and Undo. Used by
 * the Intentions section, All your intentions and Tasks on other days.
 */
export function usePlan() {
  const flow = useSheetFlow<SheetName>();
  const oldest = useFirstLogDay();
  const resolve = useServerIds();
  const intentions = useIntentions();
  const holds = useEveryHold();
  const statuses = useTaskStatuses();
  const priorities = useTaskPriorities();

  const addTaskM = useOfflineMutation(createTask);
  const updateTaskM = useOfflineMutation(updateTask);
  const clearTaskM = useOfflineMutation(clearTask);
  const addHoldM = useOfflineMutation(createHold);
  const updateHoldM = useOfflineMutation(updateHold);
  const clearHoldM = useOfflineMutation(clearHold);
  const addIntentionM = useOfflineMutation(createIntention);
  const renameM = useOfflineMutation(renameIntention);
  const removeM = useOfflineMutation(removeIntention);
  const archiveM = useOfflineMutation(archiveIntention);
  const unarchiveM = useOfflineMutation(unarchiveIntention);

  const all = useMemo(() => intentions.data ?? [], [intentions.data]);
  const uses = useMemo(() => usesOf(intentions.data, holds.data), [intentions.data, holds.data]);
  const nameOf = (id: string | null) => (id ? (all.find((i) => resolve(i.id) === resolve(id))?.name ?? null) : null);

  // ── Tasks ────────────────────────────────────────────────────────────────

  const [taskState, setTask] = useState<TaskDraft>(() => emptyTask(today(), null));
  // Ids as the server knows them: an intention written a moment ago stays chosen once its create is sent
  const task = useMemo(
    () => ({ ...taskState, id: resolveId(resolve, taskState.id), intentionId: resolveId(resolve, taskState.intentionId) }),
    [taskState, resolve]
  );
  const [openedTask, setOpenedTask] = useState<Task | null>(null);

  function taskDraftOf(t: Task): TaskDraft {
    return {
      id: resolve(t.id),
      prevDate: dayOf(t.date),
      title: t.title,
      date: dayOf(t.date),
      intentionId: resolveId(resolve, t.intentionId),
      intentionName: nameOf(t.intentionId) ?? t.intention?.name ?? null,
      status: statusOf(t, statuses.data),
      priority: priorityOf(t, priorities.data),
      notes: t.notes ?? '',
    };
  }

  function taskVars(d: TaskDraft): TaskVars {
    const sId = statuses.data ? statusId(statuses.data, d.status) : undefined;
    const pId = priorities.data ? priorityId(priorities.data, d.priority) : undefined;
    return {
      title: d.title.trim().replace(/\s+/g, ' '),
      date: d.date,
      intentionId: d.intentionId ? resolve(d.intentionId) : null,
      intentionName: d.intentionId ? (nameOf(d.intentionId) ?? d.intentionName) : null,
      statusId: sId,
      priorityId: pId,
      status: refRow(statuses.data, sId ?? null),
      priority: refRow(priorities.data, pId ?? null),
      notes: d.notes.trim() || null,
      today: today(),
    };
  }

  function addTask(opts: { day?: Day; intentionId?: string | null } = {}) {
    const intention = opts.intentionId ? (all.find((i) => i.id === opts.intentionId) ?? null) : null;
    setOpenedTask(null);
    setTask(emptyTask(opts.day ?? today(), intention && !intention.archivedAt ? intention : null));
    flow.show('task');
  }

  function openTask(t: Task) {
    setOpenedTask(t);
    setTask(taskDraftOf(t));
    flow.show('task');
  }

  function saveTask(another = false) {
    if (!another) flow.close();
    const vars = taskVars(task);
    if (!task.id || !openedTask) {
      const { clientId } = addTaskM.mutate(vars, {
        toast: { message: 'Task added', action: 'Undo', onAction: () => clearTaskM.mutate({ id: clientId, date: vars.date }, { toast: null }) },
      });
      // Writing a few in a row: the next one starts empty, on the same day
      if (another) setTask((d) => ({ ...d, title: '', notes: '' }));
      return;
    }
    const before = openedTask;
    const beforeDraft = taskDraftOf(before);
    const id = resolve(task.id);
    const onlyDone =
      task.status === 'done' &&
      beforeDraft.status !== 'done' &&
      vars.title === beforeDraft.title &&
      task.date === beforeDraft.date &&
      task.intentionId === beforeDraft.intentionId &&
      task.priority === beforeDraft.priority &&
      task.notes.trim() === beforeDraft.notes.trim();
    updateTaskM.mutate(
      { ...vars, id, prevDate: task.prevDate ?? task.date },
      {
        toast: {
          // IN-Task-done: a toast with Undo, no confetti, no count of what's left
          message: onlyDone ? `“${vars.title}” marked done` : 'Changes saved',
          // IN-Offline: "Task marked done · saved on this device, will sync"
          ...(onlyDone ? { offline: 'Task marked done' } : { keepUndo: true }),
          action: 'Undo',
          onAction: () => updateTaskM.mutate({ ...taskVars(beforeDraft), id, prevDate: vars.date }, { toast: null }),
        },
      }
    );
  }

  /**
   * A press on a task's circle: done, or back on the list. Everything else
   * about it stays as it is, except that with `countsToday` a task from
   * another day, done now, counts for today.
   */
  function toggleTask(t: Task, countsToday = false) {
    if (!statuses.data) {
      // The three statuses have never reached this device (first open, offline)
      toast.show({ message: 'Couldn’t mark that yet. Try again once you’re online.' });
      return;
    }
    const before = taskDraftOf(t);
    const done = before.status !== 'done';
    const id = resolve(t.id);
    const write = (d: TaskDraft) => ({ ...taskVars(d), id, prevDate: before.date, onlyStatus: true });
    const after = { ...before, status: done ? ('done' as const) : ('todo' as const), ...(done && countsToday ? { date: today() } : null) };
    updateTaskM.mutate(write(after), {
      toast: {
        message: done ? `“${before.title}” marked done` : `“${before.title}” is back on your list`,
        offline: done ? 'Task marked done' : 'Task back on your list',
        action: 'Undo',
        onAction: () => updateTaskM.mutate({ ...write(before), prevDate: after.date }, { toast: null }),
      },
    });
  }

  /** What a hand on its piece of the day can do: done, or back on the list, as its circle does it. Null until the three statuses are here. */
  function byHand(t: Task, doneOn: Day = today()): ByHand | null {
    if (!statuses.data) return null;
    const before = taskDraftOf(t);
    const id = resolve(t.id);
    const set = (from: TaskDraft, to: TaskDraft) => updateTaskM.mutate({ ...taskVars(to), id, prevDate: from.date, onlyStatus: true }, { toast: null });
    return {
      stops: [{ part: 0, words: 'Not done' }, { part: 1, words: 'Done' }],
      at: before.status === 'done' ? 1 : 0,
      to: (stop) => {
        const after = { ...before, status: stop ? ('done' as const) : ('todo' as const), ...(stop ? { date: doneOn } : null) };
        set(before, after);
        return () => set(after, before);
      },
    };
  }

  /** A task from an earlier day, still to do: today, tomorrow, another day, or not at all. */
  function openCarried(t: Task) {
    setOpenedTask(t);
    setTask(taskDraftOf(t));
    flow.show('carried');
  }

  function moveOpenedTo(date: Day, words: string) {
    flow.close();
    const before = openedTask;
    if (!before) return;
    const draft = taskDraftOf(before);
    const id = resolve(before.id);
    updateTaskM.mutate(
      { ...taskVars({ ...draft, date }), id, prevDate: draft.date },
      {
        toast: {
          message: `“${draft.title}” is on ${words}’s list`,
          keepUndo: true,
          action: 'Undo',
          onAction: () => updateTaskM.mutate({ ...taskVars(draft), id, prevDate: date }, { toast: null }),
        },
      }
    );
  }

  function clearOpenedTask() {
    flow.close();
    const before = openedTask;
    if (!before) return;
    const beforeDraft = taskDraftOf(before);
    clearTaskM.mutate(
      { id: resolve(before.id), date: dayOf(before.date) },
      { toast: { message: 'Task cleared', action: 'Undo', onAction: () => addTaskM.mutate(taskVars(beforeDraft), { toast: null }) } }
    );
  }

  const intentionChoices: RadioOption<string>[] = [
    { value: NONE, label: NO_INTENTION },
    ...pickable(all, task.intentionId).map((i) => ({ value: i.id, label: i.name })),
  ];

  // ── Holds ────────────────────────────────────────────────────────────────

  const [holdState, setHold] = useState<HoldDraft>(() => ({ id: null, intentionId: null, span: 'week', picked: rangeOf('today', { startDate: today(), endDate: today() }), notes: '' }));
  // As for the task: a new intention written from this sheet stays chosen once its create is sent
  const hold = useMemo(
    () => ({ ...holdState, id: resolveId(resolve, holdState.id), intentionId: resolveId(resolve, holdState.intentionId) }),
    [holdState, resolve]
  );
  const [openedHold, setOpenedHold] = useState<IntentionHold | null>(null);
  const [firstDay, setFirstDay] = useState<Day>(today());

  function holdDraftOf(h: IntentionHold): HoldDraft {
    const r = holdRange(h);
    const base = { id: resolve(h.id), intentionId: resolve(h.intentionId), notes: h.notes ?? '' };
    // No last day (made elsewhere): Pick dates, kept open until other dates are picked
    if (r.endDate === null) return { ...base, span: 'dates', picked: { startDate: r.startDate, endDate: r.startDate }, openEnd: true };
    const range: DayRange = { startDate: r.startDate, endDate: r.endDate };
    return { ...base, span: spanOf(range), picked: range };
  }

  /** The days a draft stands for; endDate null while an open-ended hold is left open. */
  function draftRange(d: HoldDraft): HoldRange {
    if (d.span === 'dates' && d.openEnd) return { startDate: d.picked.startDate, endDate: null };
    return rangeOf(d.span, d.picked);
  }

  const holdRangeNow = draftRange(hold);

  function holdVars(d: HoldDraft, range: HoldRange): HoldVars {
    const id = resolve(d.intentionId!);
    return {
      intentionId: id,
      intentionName: nameOf(id) ?? '',
      startDate: range.startDate,
      endDate: range.endDate,
      notes: d.notes.trim() || null,
      day: today(),
    };
  }

  function startHold(intentionId?: string) {
    setOpenedHold(null);
    const t = today();
    setHold({ id: null, intentionId: intentionId ?? null, span: 'week', picked: { startDate: t, endDate: t }, notes: '' });
    flow.show('hold');
  }

  function openHold(h: IntentionHold) {
    setOpenedHold(h);
    setHold(holdDraftOf(h));
    flow.show('hold');
  }

  function saveHold() {
    flow.close();
    const vars = holdVars(hold, holdRangeNow);
    if (!hold.id || !openedHold) {
      const { clientId } = addHoldM.mutate(vars, {
        toast: { message: `Holding “${vars.intentionName}”`, action: 'Undo', onAction: () => clearHoldM.mutate({ id: clientId, day: vars.day }, { toast: null }) },
      });
      return;
    }
    const before = holdDraftOf(openedHold);
    const id = resolve(hold.id);
    updateHoldM.mutate(
      { ...vars, id },
      { toast: { message: 'Changes saved', keepUndo: true, action: 'Undo', onAction: () => updateHoldM.mutate({ ...holdVars(before, savedRange(before)), id }, { toast: null }) } }
    );
  }

  /** The hold runs past today and has begun: End it today makes today its last day. */
  const canEnd = !!openedHold && holdCovers(openedHold, today()) && holdRange(openedHold).endDate !== today();

  function endHold() {
    flow.close();
    if (!openedHold || !hold.id) return;
    const before = holdDraftOf(openedHold);
    const id = resolve(hold.id);
    const vars = holdVars(before, { startDate: before.picked.startDate, endDate: today() });
    updateHoldM.mutate(
      { ...vars, id },
      { toast: { message: `“${vars.intentionName}” ends today`, keepUndo: true, action: 'Undo', onAction: () => updateHoldM.mutate({ ...holdVars(before, savedRange(before)), id }, { toast: null }) } }
    );
  }

  const holdChoices: RadioOption<string>[] = pickable(all, hold.intentionId).map((i) => ({
    value: i.id,
    label: i.name,
    description: intentionDescription(uses.get(i.id)),
  }));

  // ── Intentions ───────────────────────────────────────────────────────────

  const [intention, setIntention] = useState<Intention | null>(null);
  const [after, setAfter] = useState<After>(null);

  function newIntention(then: After = null) {
    setIntention(null);
    setAfter(then);
    if (then) flow.swap('intention');
    else flow.show('intention');
  }

  function openIntention(i: Intention) {
    setIntention(i);
    setAfter(null);
    flow.show(i.archivedAt ? 'restore' : 'intention');
  }

  /** Back to the hold being made, with this intention chosen. */
  function backToHold(id: string) {
    setHold((h) => ({ ...h, intentionId: id }));
    flow.swap('hold');
  }

  function saveIntention(name: string) {
    if (intention) {
      flow.close();
      const before = intention.name;
      const id = resolve(intention.id);
      if (before === name) return;
      renameM.mutate({ id, name }, { toast: { message: 'Changes saved', keepUndo: true, action: 'Undo', onAction: () => renameM.mutate({ id, name: before }, { toast: null }) } });
      return;
    }
    if (after === 'hold') {
      const { clientId } = addIntentionM.mutate({ name }, { toast: null });
      backToHold(clientId);
      return;
    }
    flow.close();
    const { clientId } = addIntentionM.mutate(
      { name },
      { toast: { message: 'Intention saved', action: 'Undo', onAction: () => removeM.mutate({ id: clientId }, { toast: null }) } }
    );
  }

  function restore(i: Intention) {
    unarchiveM.mutate({ id: resolve(i.id) }, { toast: { message: `“${i.name}” is back` } });
    if (after === 'hold') backToHold(i.id);
    else flow.close();
  }

  function removeOpened() {
    flow.close();
    if (!intention) return;
    const { name } = intention;
    removeM.mutate(
      { id: resolve(intention.id) },
      { toast: { message: `Removed “${name}”`, action: 'Undo', onAction: () => addIntentionM.mutate({ name }, { toast: null }) } }
    );
  }

  function archiveOpened() {
    flow.close();
    if (!intention) return;
    const id = resolve(intention.id);
    archiveM.mutate(
      { id, at: new Date().toISOString() },
      { toast: { message: `“${intention.name}” archived`, keepUndo: true, action: 'Undo', onAction: () => unarchiveM.mutate({ id }, { toast: null }) } }
    );
  }

  function showTasksOf() {
    flow.close();
    if (intention) router.push(tasksHref(resolve(intention.id)));
  }

  // ── The sheets ───────────────────────────────────────────────────────────

  const t = today();
  const sheets: ReactNode = (
    <>
      <CarriedSheet
        visible={flow.is('carried')}
        title={openedTask?.title ?? ''}
        day={openedTask ? dayOf(openedTask.date) : t}
        onToday={() => moveOpenedTo(t, 'today')}
        onTomorrow={() => moveOpenedTo(shiftDay(t, 1), 'tomorrow')}
        onOpen={() => flow.swap('task')}
        onLetGo={clearOpenedTask}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <TaskSheet
        visible={flow.is('task')}
        savedTitle={openedTask?.title ?? ''}
        draft={task}
        onDraft={setTask}
        onChooseDay={() => flow.swap('taskDay')}
        onChooseIntention={() => flow.swap('taskIntention')}
        onSave={saveTask}
        onClear={clearOpenedTask}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('taskDay')}
        value={task.date}
        min={oldest}
        max={newestTaskDay()}
        shortcuts={[
          { label: 'Today', day: t },
          { label: 'Tomorrow', day: shiftDay(t, 1) },
        ]}
        note={`A task can be planned for any day in the year ahead, or ${oldest > oldestTaskDay() ? 'any day since you began' : 'the year gone'}.`}
        onChoose={(date) => {
          setTask((d) => ({ ...d, date }));
          flow.swap('task');
        }}
        onClose={() => flow.swap('task')}
        onClosed={flow.onClosed}
      />
      <ChoiceSheet
        visible={flow.is('taskIntention')}
        title="For which intention, if any"
        options={intentionChoices}
        value={task.intentionId ?? NONE}
        onChoose={(id) => {
          setTask((d) => ({ ...d, intentionId: id || null, intentionName: id ? nameOf(id) : null }));
          flow.swap('task');
        }}
        onClose={() => flow.swap('task')}
        onClosed={flow.onClosed}
      />
      <HoldSheet
        visible={flow.is('hold')}
        savedName={openedHold ? (nameOf(openedHold.intentionId) ?? openedHold.intention?.name ?? '') : ''}
        draft={hold}
        onDraft={setHold}
        options={holdChoices}
        range={holdRangeNow}
        canEnd={canEnd}
        onWriteNew={() => newIntention('hold')}
        onPickDates={() => {
          setFirstDay(hold.span === 'dates' ? hold.picked.startDate : t);
          flow.swap('holdFirst');
        }}
        onSave={saveHold}
        onEnd={endHold}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('holdFirst')}
        title="First day"
        value={firstDay}
        min={oldest}
        max={newestTaskDay()}
        shortcuts={[
          { label: 'Today', day: t },
          { label: 'Tomorrow', day: shiftDay(t, 1) },
        ]}
        note="Then choose the last day you’ll hold it."
        onChoose={(d) => {
          setFirstDay(d);
          flow.swap('holdLast');
        }}
        onClose={() => flow.swap('hold')}
        onClosed={flow.onClosed}
      />
      <DayPickerSheet
        visible={flow.is('holdLast')}
        title="Last day"
        value={hold.span === 'dates' && hold.picked.endDate >= firstDay ? hold.picked.endDate : firstDay}
        min={firstDay}
        max={newestTaskDay()}
        shortcuts={[]}
        note="Choose the same day to hold it for one day."
        onChoose={(d) => {
          setHold((h) => ({ ...h, span: 'dates', picked: { startDate: firstDay, endDate: d }, openEnd: false }));
          flow.swap('hold');
        }}
        onClose={() => flow.swap('hold')}
        onClosed={flow.onClosed}
      />
      <IntentionSheet
        visible={flow.is('intention')}
        intention={intention}
        use={intention ? uses.get(intention.id) : undefined}
        all={all}
        onSave={saveIntention}
        onRestore={restore}
        onRemove={removeOpened}
        onArchive={archiveOpened}
        onShowTasks={showTasksOf}
        onClose={() => (after === 'hold' ? flow.swap('hold') : flow.close())}
        onClosed={flow.onClosed}
      />
      <RestoreSheet
        visible={flow.is('restore')}
        name={intention?.name ?? ''}
        body="You archived this intention. Its tasks and holds still show it. Bring it back to hold it and link tasks to it again."
        onRestore={() => intention && restore(intention)}
        onClose={flow.close}
        onClosed={flow.onClosed}
      />
    </>
  );

  // uses' task counts are usageCount less the holds: only right once every hold is read
  return { addTask, openTask, openCarried, toggleTask, byHand, startHold, openHold, newIntention: () => newIntention(null), openIntention, sheets, uses, usesKnown: !!holds.data };
}

type HoldRange = { startDate: Day; endDate: Day | null };

/** The days a hold had when it was opened: its own range, open-ended kept open. */
function savedRange(d: HoldDraft): HoldRange {
  return { startDate: d.picked.startDate, endDate: d.openEnd ? null : d.picked.endDate };
}

/** What a picker offers: the intentions not archived, and the one already chosen even if it is. */
function pickable(all: Intention[], chosen: string | null): Intention[] {
  return all.filter((i) => !i.archivedAt || i.id === chosen);
}
