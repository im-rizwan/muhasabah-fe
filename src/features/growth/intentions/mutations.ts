import type { QueryKey } from '@tanstack/react-query';
import { write } from '@/api/endpoint';
import {
  holdKeys,
  intentionKeys,
  intentionsApi,
  taskKeys,
  type Intention,
  type IntentionHold,
  type Task,
  type TaskReference,
} from '@/api/intentions';
import { defineOfflineMutation, type MutationContext, type OptimisticUpdate } from '@/sync';
import { shiftDay, type Day } from '@/features/shared/dates';
import { noteForCreate, noteForUpdate, onArray, removeRow, unarchiveAndResend, upsertRow, type ItemRef } from '../shared/logMutations';
import { archiveWhenInUse } from '../shared/mutations';
import { CARRY_DAYS, holdCovers, sameText } from './logic';

/** Today's day summary and any other day's: a task or a hold can change several. */
const SUMMARIES: QueryKey = ['tracking', 'summary'];

const at = (day: Day) => `${day}T00:00:00.000Z`;

/** The intention writes used in more than one place, typed by the spec. */
const intentionWrites = {
  archive: (id: string) => write('POST /customization/intentions/{id}/archive', { path: { id } }),
  unarchive: (id: string) => write('POST /customization/intentions/{id}/unarchive', { path: { id } }),
};

/** The intention a task or hold uses, brought back if archived (422 ITEM_ARCHIVED). */
function intentionRef(id: string): ItemRef {
  return { id, unarchive: intentionWrites.unarchive(id), listKey: intentionKeys.list, read: () => intentionsApi.intentions(true) };
}

// ── Intentions ─────────────────────────────────────────────────────────────────

/** IN-New-intention: a niyyah in their own words. It shows in the pickers at once, under its local id. */
export const createIntention = defineOfflineMutation<{ name: string }, Intention>({
  key: 'intentions.create',
  request: (v, ctx) => ({ ...write('POST /customization/intentions', { body: { name: v.name } }), clientId: ctx.clientId }),
  optimistic: [
    {
      queryKey: () => intentionKeys.list,
      update: (old, v, ctx) =>
        onArray<Intention>(old ?? [], (list) => {
          // A refetch may already hold the server's copy (an answer that was lost)
          const others = list.filter((i) => i.id !== ctx.clientId && !(sameText(i.name, v.name) && !i.archivedAt));
          return [...others, { id: ctx.clientId, name: v.name, archivedAt: null, usageCount: 0 }];
        }),
    },
  ],
  invalidate: () => [intentionKeys.list],
  // 409: the name is taken. One they archived comes back; one written on another device is used as it is.
  onConflict: async (error, { vars }) => {
    if (error.status !== 409) return null;
    const found = (await intentionsApi.intentions(true)).find((i) => sameText(i.name, vars.name));
    if (!found) return null;
    if (found.archivedAt) return intentionWrites.unarchive(found.id);
    return { resolved: true, data: found };
  },
});

/** Rewording: tasks and holds point to it by id, so they show the new words. */
export const renameIntention = defineOfflineMutation<{ id: string; name: string }, Intention>({
  key: 'intentions.rename',
  request: (v) => write('PUT /customization/intentions/{id}', { path: { id: v.id }, body: { name: v.name } }),
  optimistic: [
    {
      queryKey: () => intentionKeys.list,
      update: (old, v) => onArray<Intention>(old, (list) => list.map((i) => (i.id === v.id ? { ...i, name: v.name } : i))),
    },
  ],
  invalidate: () => [intentionKeys.list, holdKeys.all, taskKeys.all, SUMMARIES],
});

/** Only an intention no task or hold uses is deleted; a 409 ITEM_IN_USE archives it instead. */
export const removeIntention = defineOfflineMutation<{ id: string }>({
  key: 'intentions.remove',
  request: (v) => write('DELETE /customization/intentions/{id}', { path: { id: v.id } }),
  optimistic: [{ queryKey: () => intentionKeys.list, update: (old, v) => onArray<Intention>(old, (list) => list.filter((i) => i.id !== v.id)) }],
  invalidate: () => [intentionKeys.list],
  onConflict: (error, { vars }) => archiveWhenInUse(intentionWrites.archive(vars.id))(error),
});

function setArchived(old: unknown, id: string, at: string | null): unknown {
  return onArray<Intention>(old, (list) => list.map((i) => (i.id === id ? { ...i, archivedAt: at === null ? null : (i.archivedAt ?? at) } : i)));
}

/** An intention in use leaves the pickers; its tasks and holds keep it (PLAN: archive, not delete). */
export const archiveIntention = defineOfflineMutation<{ id: string; at: string }, Intention>({
  key: 'intentions.archive',
  request: (v) => intentionWrites.archive(v.id),
  optimistic: [{ queryKey: () => intentionKeys.list, update: (old, v) => setArchived(old, v.id, v.at) }],
  invalidate: () => [intentionKeys.list],
});

/**
 * The intention's usageCount counts its holds and tasks together (note 99):
 * a new one counts at once, so the tasks worked out from it (usesOf) don't
 * dip by one until the list is read again.
 */
function countUse<V>(intentionId: (v: V) => string | null): OptimisticUpdate<V> {
  return {
    queryKey: () => intentionKeys.list,
    update: (old, v) => {
      const id = intentionId(v);
      return id ? onArray<Intention>(old, (list) => list.map((i) => (i.id === id ? { ...i, usageCount: (i.usageCount ?? 0) + 1 } : i))) : old;
    },
  };
}

/** Brings an archived intention back into the pickers. */
export const unarchiveIntention = defineOfflineMutation<{ id: string }, Intention>({
  key: 'intentions.unarchive',
  request: (v) => intentionWrites.unarchive(v.id),
  optimistic: [{ queryKey: () => intentionKeys.list, update: (old, v) => setArchived(old, v.id, null) }],
  invalidate: () => [intentionKeys.list],
});

// ── Holds ──────────────────────────────────────────────────────────────────────

export interface HoldVars {
  intentionId: string;
  intentionName: string;
  startDate: Day;
  /** null: no last day (an open-ended hold made elsewhere, kept open when edited). */
  endDate: Day | null;
  notes: string | null;
  /** The day it was made (the API's `date`): today, and the day "Holding now" is read for. */
  day: Day;
}

const holdRow = (v: HoldVars, id: string): IntentionHold => ({
  id,
  intentionId: v.intentionId,
  intention: { id: v.intentionId, name: v.intentionName },
  startDate: at(v.startDate),
  endDate: v.endDate ? at(v.endDate) : null,
  date: at(v.day),
  notes: v.notes,
});

/** Puts the hold in "Holding now" when it covers that day, and takes it out when it no longer does. */
function placeHold(old: unknown, row: IntentionHold, day: Day): unknown {
  return onArray<IntentionHold>(old, (list) => (holdCovers(row, day) ? upsertRow(list, row) : removeRow(list, row.id)));
}

const holdInvalidate = () => [holdKeys.all, intentionKeys.list, SUMMARIES];

/** IN-Hold: holding an intention for a while. */
export const createHold = defineOfflineMutation<HoldVars, IntentionHold>({
  key: 'intentions.hold.create',
  request: (v, ctx) => ({
    ...write('POST /tracking/intentions', {
      body: { intentionId: v.intentionId, startDate: v.startDate, endDate: v.endDate ?? undefined, date: v.day, notes: noteForCreate(v.notes) },
    }),
    clientId: ctx.clientId,
  }),
  optimistic: [
    { queryKey: (v) => holdKeys.day(v.day), update: (old, v, ctx) => placeHold(old ?? [], holdRow(v, ctx.clientId), v.day) },
    { queryKey: () => holdKeys.every, update: (old, v, ctx) => onArray<IntentionHold>(old, (list) => upsertRow(list, holdRow(v, ctx.clientId))) },
    countUse<HoldVars>((v) => v.intentionId),
  ],
  invalidate: holdInvalidate,
  onConflict: (error, { request, vars }) => unarchiveAndResend(error, request, [intentionRef(vars.intentionId)]),
});

export type HoldUpdateVars = HoldVars & { id: string };

/** IN-Hold-edit: another intention, other days, the note; End it today sets the last day to today. */
export const updateHold = defineOfflineMutation<HoldUpdateVars, IntentionHold>({
  key: 'intentions.hold.update',
  request: (v) =>
    write('PUT /tracking/intentions/{id}', {
      path: { id: v.id },
      body: { intentionId: v.intentionId, startDate: v.startDate, endDate: v.endDate, notes: noteForUpdate(v.notes) },
    }),
  optimistic: [
    { queryKey: (v) => holdKeys.day(v.day), update: (old, v) => placeHold(old, holdRow(v, v.id), v.day) },
    { queryKey: () => holdKeys.every, update: (old, v) => onArray<IntentionHold>(old, (list) => upsertRow(list, holdRow(v, v.id))) },
  ],
  invalidate: holdInvalidate,
  // Switched to an intention archived elsewhere (keeping the one it has always saves)
  onConflict: (error, { request, vars }) => unarchiveAndResend(error, request, [intentionRef(vars.intentionId)]),
});

/** A hold made by mistake (Undo of a new hold). */
export const clearHold = defineOfflineMutation<{ id: string; day: Day }>({
  key: 'intentions.hold.clear',
  request: (v) => write('DELETE /tracking/intentions/{id}', { path: { id: v.id } }),
  optimistic: [
    { queryKey: (v) => holdKeys.day(v.day), update: (old, v) => onArray<IntentionHold>(old, (list) => removeRow(list, v.id)) },
    { queryKey: () => holdKeys.every, update: (old, v) => onArray<IntentionHold>(old, (list) => removeRow(list, v.id)) },
  ],
  invalidate: holdInvalidate,
});

// ── Tasks ──────────────────────────────────────────────────────────────────────

export interface TaskVars {
  title: string;
  /** The day it's planned for. */
  date: Day;
  intentionId: string | null;
  intentionName: string | null;
  /** Reference ids; undefined when the list isn't known (offline on a first launch): left as it is. */
  statusId?: string | null;
  priorityId?: string | null;
  /** The reference rows, for the row shown before the server answers. */
  status: TaskReference | null;
  priority: TaskReference | null;
  notes: string | null;
  /** Today when the write was made: which of Coming up and Earlier the task belongs in. */
  today: Day;
}

export type TaskUpdateVars = TaskVars & {
  id: string;
  prevDate: Day;
  /** Send where it stands (and its day, when ticking moved it) and nothing else, so ticking it never puts back words changed on another device. */
  onlyStatus?: boolean;
};

const taskRow = (v: TaskVars, id: string): Task => ({
  id,
  title: v.title,
  date: at(v.date),
  intentionId: v.intentionId,
  intention: v.intentionId ? { id: v.intentionId, name: v.intentionName ?? '' } : null,
  taskStatusId: v.statusId ?? v.status?.id ?? null,
  taskStatus: v.status,
  taskPriorityId: v.priorityId ?? v.priority?.id ?? null,
  taskPriority: v.priority,
  notes: v.notes,
});

/** Puts the task in a cached list when its day belongs there, and takes it out when it no longer does. */
function placeTask(old: unknown, row: Task, belongs: (day: Day) => boolean): unknown {
  return onArray<Task>(old, (list) => (belongs(row.date.slice(0, 10)) ? upsertRow(list, row) : removeRow(list, row.id)));
}

/** Every list a task can show in: its day, the day it moved from, Coming up and Earlier. */
function taskLists<V extends TaskVars>(): OptimisticUpdate<V>[] {
  const moved = (v: V) => ((v as Partial<TaskUpdateVars>).prevDate ?? v.date) as Day;
  const row = (v: V, ctx: MutationContext) => taskRow(v, (v as Partial<TaskUpdateVars>).id ?? ctx.clientId);
  return [
    { queryKey: (v) => taskKeys.day(v.date), update: (old, v, ctx) => placeTask(old, row(v, ctx), (d) => d === v.date) },
    { queryKey: (v) => taskKeys.day(moved(v)), update: (old, v, ctx) => placeTask(old, row(v, ctx), (d) => d === moved(v)) },
    { queryKey: () => taskKeys.ahead, update: (old, v, ctx) => placeTask(old, row(v, ctx), (d) => d > v.today) },
    { queryKey: () => taskKeys.earlier, update: (old, v, ctx) => placeTask(old, row(v, ctx), (d) => d < v.today) },
    { queryKey: () => taskKeys.recent, update: (old, v, ctx) => placeTask(old, row(v, ctx), (d) => d < v.today && d >= shiftDay(v.today, -CARRY_DAYS)) },
  ];
}

const taskInvalidate = () => [taskKeys.all, intentionKeys.list, SUMMARIES];

/** The fields an edit sends: undefined status or importance (the list isn't known yet) is left as it is. */
function taskBody(v: TaskVars) {
  return {
    title: v.title,
    date: v.date,
    ...(v.statusId !== undefined ? { taskStatusId: v.statusId } : {}),
    ...(v.priorityId !== undefined ? { taskPriorityId: v.priorityId } : {}),
  };
}

/** IN-Task-add. A task saved with no status has none, so To do is sent (flows/11). */
export const createTask = defineOfflineMutation<TaskVars, Task>({
  key: 'tasks.create',
  request: (v, ctx) => ({
    ...write('POST /tracking/tasks', {
      // A create leaves out what it doesn't set (null is for clearing on an edit)
      body: {
        title: v.title,
        date: v.date,
        ...(v.statusId ? { taskStatusId: v.statusId } : {}),
        ...(v.priorityId ? { taskPriorityId: v.priorityId } : {}),
        ...(v.intentionId ? { intentionId: v.intentionId } : {}),
        notes: noteForCreate(v.notes),
      },
    }),
    clientId: ctx.clientId,
  }),
  optimistic: [...taskLists<TaskVars>(), countUse<TaskVars>((v) => v.intentionId)],
  invalidate: taskInvalidate,
  onConflict: (error, { request, vars }) => unarchiveAndResend(error, request, vars.intentionId ? [intentionRef(vars.intentionId)] : []),
});

/** IN-Task-detail: where it stands (marking it done), its words, day, intention, importance and note. */
export const updateTask = defineOfflineMutation<TaskUpdateVars, Task>({
  key: 'tasks.update',
  request: (v) =>
    write('PUT /tracking/tasks/{id}', { path: { id: v.id }, body: v.onlyStatus && v.statusId !== undefined ? { taskStatusId: v.statusId, ...(v.date !== v.prevDate ? { date: v.date } : {}) } : { ...taskBody(v), intentionId: v.intentionId, notes: noteForUpdate(v.notes) } }),
  optimistic: taskLists<TaskUpdateVars>(),
  invalidate: taskInvalidate,
  onConflict: (error, { request, vars }) => unarchiveAndResend(error, request, vars.intentionId ? [intentionRef(vars.intentionId)] : []),
});

/** Clear this task. */
export const clearTask = defineOfflineMutation<{ id: string; date: Day }>({
  key: 'tasks.clear',
  request: (v) => write('DELETE /tracking/tasks/{id}', { path: { id: v.id } }),
  optimistic: [
    { queryKey: (v) => taskKeys.day(v.date), update: (old, v) => onArray<Task>(old, (list) => removeRow(list, v.id)) },
    { queryKey: () => taskKeys.ahead, update: (old, v) => onArray<Task>(old, (list) => removeRow(list, v.id)) },
    { queryKey: () => taskKeys.earlier, update: (old, v) => onArray<Task>(old, (list) => removeRow(list, v.id)) },
    { queryKey: () => taskKeys.recent, update: (old, v) => onArray<Task>(old, (list) => removeRow(list, v.id)) },
  ],
  invalidate: taskInvalidate,
});
