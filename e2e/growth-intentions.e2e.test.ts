import { authApi } from '@/api/auth';
import { __setAdapterForTests, http, setSessionExpiredHandler } from '@/api/client';
import { toApiError, type ApiError } from '@/api/errors';
import type { Envelope } from '@/api/types';
import { usersApi } from '@/api/users';
import { tokenStore } from '@/services/tokens';
import type { OfflineMutationDefinition, OutboxRequest } from '@/sync';
import type { AxiosAdapter } from 'axios';
import { nodeHttpAdapter } from './node-adapter';
import { latestOtp } from './db';
import { intentionsApi, type Intention, type IntentionHold, type Task } from '@/api/intentions';
import { readAll } from '@/api/growth';
import { shiftDay, today } from '@/features/growth/shared/dates';
import { newestTaskDay, oldestTaskDay, priorityId, refRow, statusId, statusOf, weekOf } from '@/features/growth/intentions/logic';
import {
  archiveIntention,
  clearHold,
  clearTask,
  createHold,
  createIntention,
  createTask,
  removeIntention,
  renameIntention,
  updateHold,
  updateTask,
  type HoldVars,
  type TaskVars,
} from '@/features/growth/intentions/mutations';

jest.mock('@/constants/config', () => ({
  Config: { apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001/api/v1', appEnv: 'test', sentryDsn: '' },
}));
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => void store.set(k, v),
      remove: async (k: string) => void store.delete(k),
    },
  };
});
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/** The shared node adapter drops `params` and turns an empty (204) body into null, where axios in the app gives ''. */
const adapter: AxiosAdapter = async (config) => {
  const query = new URLSearchParams(
    Object.entries((config.params ?? {}) as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)])
  ).toString();
  const res = await nodeHttpAdapter({ ...config, params: undefined, url: query ? `${config.url}?${query}` : config.url });
  return res.data === null ? { ...res, data: '' } : res;
};

const fails = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a failure');
    },
    (e: ApiError) => e
  );

/** Sends a write exactly as the outbox would: the definition's own request, through the same axios instance. */
async function send<V, T = unknown>(def: OfflineMutationDefinition<V, any>, vars: V): Promise<T> {
  return sendRequest<T>(def.request(vars, { clientId: 'e2e' }));
}

async function sendRequest<T>(req: OutboxRequest): Promise<T> {
  try {
    const res = await http.request<Envelope<T>>({ method: req.method, url: req.path, data: req.body });
    return res.data?.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}

/** What the outbox does on a conflict: asks the definition, then sends its fix (or takes its answer). */
async function resolveConflict<V, T>(def: OfflineMutationDefinition<V, any>, vars: V, error: ApiError): Promise<T | 'resolved'> {
  const fix = await def.onConflict!(error, { request: def.request(vars, { clientId: 'e2e' }), vars });
  if (!fix) throw new Error('no fix for the conflict');
  if (fix === 'resolved') return fix;
  if ('resolved' in fix) return fix.data as T;
  return sendRequest<T>(fix as OutboxRequest);
}

const stamp = Date.now();
const email = `e2e.intentions.${stamp}@example.com`;
const password = 'Quiet-dawn24';
const day = today();
const week = weekOf(day);

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await authApi.register(email, password);
  const res = await authApi.verifyEmail(email, latestOtp(email, 'EMAIL_VERIFICATION'));
  await tokenStore.set(res.tokens);
  await usersApi.onboard({ displayName: 'Intentions tester', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
});

const holdVars = (intention: Intention, startDate: string, endDate: string): HoldVars => ({
  intentionId: intention.id,
  intentionName: intention.name,
  startDate,
  endDate,
  notes: null,
  day,
});

describe('Intentions and tasks against the real API', () => {
  it('knows every status and importance the design uses', async () => {
    const statuses = await intentionsApi.taskStatuses();
    const priorities = await intentionsApi.taskPriorities();
    for (const s of ['todo', 'doing', 'done'] as const) expect(statusId(statuses, s)).toEqual(expect.any(String));
    for (const p of ['low', 'normal', 'high'] as const) expect(priorityId(priorities, p)).toEqual(expect.any(String));
  });

  it('writes an intention, holds it this week, and Holding now finds it', async () => {
    const name = `Be gentle at home ${stamp}`;
    const intention = await send<{ name: string }, Intention>(createIntention, { name });
    expect(intention).toMatchObject({ name });

    // The same words (other case): 409, and the handler uses the one there
    const dup = { name: name.toUpperCase() };
    const conflict = await fails(send(createIntention, dup));
    expect(conflict).toMatchObject({ status: 409 });
    await expect(resolveConflict(createIntention, dup, conflict)).resolves.toMatchObject({ id: intention.id });

    const hold = await send<HoldVars, IntentionHold>(createHold, holdVars(intention, week.startDate, week.endDate));
    const now = await readAll(intentionsApi.holds, { startDate: day, endDate: day });
    expect(now.map((h) => h.id)).toContain(hold.id);

    // A last day before the first is refused
    expect((await fails(send(createHold, holdVars(intention, day, shiftDay(day, -1))))).status).toBeGreaterThanOrEqual(400);

    // End it today: the last day becomes today, and it still covers today
    await send(updateHold, { ...holdVars(intention, week.startDate, day), id: hold.id });
    const ended = (await readAll(intentionsApi.holds, { startDate: day, endDate: day })).find((h) => h.id === hold.id)!;
    expect(ended.endDate?.slice(0, 10)).toBe(day);
    // Ended yesterday: no longer held now
    await send(updateHold, { ...holdVars(intention, shiftDay(day, -3), shiftDay(day, -1)), id: hold.id });
    expect((await readAll(intentionsApi.holds, { startDate: day, endDate: day })).map((h) => h.id)).not.toContain(hold.id);

    await send(renameIntention, { id: intention.id, name: `${name}, always` });
    expect((await intentionsApi.intentions()).find((i) => i.id === intention.id)).toMatchObject({ name: `${name}, always`, usageCount: 1 });
    await send(clearHold, { id: hold.id, day });
  });

  it('adds tasks for today and days ahead, marks one done, and reads Coming up and Earlier', async () => {
    const statuses = await intentionsApi.taskStatuses();
    const priorities = await intentionsApi.taskPriorities();
    const intention = await send<{ name: string }, Intention>(createIntention, { name: `Seek knowledge ${stamp}` });
    const vars = (title: string, date: string, extra: Partial<TaskVars> = {}): TaskVars => ({
      title,
      date,
      intentionId: intention.id,
      intentionName: intention.name,
      statusId: statusId(statuses, 'todo'),
      priorityId: priorityId(priorities, 'high'),
      status: refRow(statuses, statusId(statuses, 'todo')),
      priority: refRow(priorities, priorityId(priorities, 'high')),
      notes: null,
      today: day,
      ...extra,
    });

    const todayTask = await send<TaskVars, Task>(createTask, vars('Read the chapter on wudu', day));
    expect(todayTask).toMatchObject({ intentionId: intention.id, taskStatusId: statusId(statuses, 'todo') });
    const soon = await send<TaskVars, Task>(createTask, vars('Send the reading list', shiftDay(day, 1)));
    const later = await send<TaskVars, Task>(createTask, vars('Bring dates for the iftar', shiftDay(day, 30), { intentionId: null, intentionName: null }));
    const past = await send<TaskVars, Task>(createTask, vars('Renew the car insurance', shiftDay(day, -6), { intentionId: null, intentionName: null }));

    // Planned too far ahead: the day picker stops a day short of a year, the API agrees
    expect(await fails(send(createTask, vars('Too far', shiftDay(newestTaskDay(), 5))))).toMatchObject({ status: 422 });

    const ahead = await readAll(intentionsApi.tasks, { startDate: shiftDay(day, 1), endDate: newestTaskDay() });
    expect(ahead.map((t) => t.id)).toEqual(expect.arrayContaining([soon.id, later.id]));
    const earlier = await readAll(intentionsApi.tasks, { startDate: oldestTaskDay(), endDate: shiftDay(day, -1) });
    expect(earlier.map((t) => t.id)).toEqual([past.id]);

    // Mark it done: a PUT of the whole task with the Done status
    await send(updateTask, { ...vars(todayTask.title, day, { statusId: statusId(statuses, 'done') }), id: todayTask.id, prevDate: day });
    const done = (await readAll(intentionsApi.tasks, { startDate: day, endDate: day })).find((t) => t.id === todayTask.id)!;
    expect(statusOf(done, statuses)).toBe('done');

    // Moved to tomorrow, and the intention taken off
    await send(updateTask, { ...vars(todayTask.title, shiftDay(day, 1), { intentionId: null, intentionName: null }), id: todayTask.id, prevDate: day });
    const moved = (await readAll(intentionsApi.tasks, { startDate: shiftDay(day, 1), endDate: shiftDay(day, 1) })).find((t) => t.id === todayTask.id)!;
    expect(moved).toMatchObject({ intentionId: null });

    // A task with no status counts as To do
    const bare = await send<TaskVars, Task>(createTask, vars('Call Nani', day, { statusId: undefined, priorityId: undefined, intentionId: null }));
    expect(statusOf(bare, statuses)).toBe('todo');

    for (const t of [todayTask, soon, later, past, bare]) await send(clearTask, { id: t.id, date: t.date.slice(0, 10) });
    await expect(readAll(intentionsApi.tasks, { startDate: oldestTaskDay(), endDate: newestTaskDay() })).resolves.toEqual([]);
  });

  it('an intention in use is archived, not removed, and comes back when it is used or written again', async () => {
    const name = `Pray on time ${stamp}`;
    const intention = await send<{ name: string }, Intention>(createIntention, { name });
    const hold = await send<HoldVars, IntentionHold>(createHold, holdVars(intention, day, day));

    // Remove: 409 ITEM_IN_USE, and the handler archives it instead
    const inUse = await fails(send(removeIntention, { id: intention.id }));
    expect(inUse).toMatchObject({ status: 409, code: 'ITEM_IN_USE' });
    await resolveConflict(removeIntention, { id: intention.id }, inUse);
    expect((await intentionsApi.intentions()).some((i) => i.id === intention.id)).toBe(false);
    expect((await intentionsApi.intentions(true)).find((i) => i.id === intention.id)).toMatchObject({ archivedAt: expect.any(String) });

    // Held again from another device's list: 422 ITEM_ARCHIVED, and the hold's handler brings it back
    const again = holdVars(intention, day, shiftDay(day, 2));
    const archivedError = await fails(send(createHold, again));
    expect(archivedError).toMatchObject({ status: 422, code: 'ITEM_ARCHIVED' });
    const resent = await resolveConflict<HoldVars, IntentionHold>(createHold, again, archivedError);
    expect(resent).toMatchObject({ intentionId: intention.id });
    expect((await intentionsApi.intentions()).some((i) => i.id === intention.id)).toBe(true);

    // Archived, then written again: 409, and the handler unarchives it
    await send(archiveIntention, { id: intention.id, at: new Date().toISOString() });
    const words = { name: name.toLowerCase() };
    const dup = await fails(send(createIntention, words));
    await resolveConflict(createIntention, words, dup);
    expect((await intentionsApi.intentions()).find((i) => i.id === intention.id)).toMatchObject({ archivedAt: null });

    // Unused once its holds are cleared: removed for good
    for (const h of [hold, resent as IntentionHold]) await send(clearHold, { id: h.id, day });
    await send(removeIntention, { id: intention.id });
    expect((await intentionsApi.intentions(true)).some((i) => i.id === intention.id)).toBe(false);
  });
});
