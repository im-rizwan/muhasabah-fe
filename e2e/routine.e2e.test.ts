import { __setAdapterForTests, http, setSessionExpiredHandler } from '@/api/client';
import { toApiError, type ApiError } from '@/api/errors';
import type { Envelope } from '@/api/types';
import type { OfflineMutationDefinition, OutboxRequest } from '@/sync';
import type { AxiosAdapter } from 'axios';
import { nodeHttpAdapter } from './node-adapter';
import { onboardOnce, openAccount, testAccount } from './account';
import { rhythmApi } from '@/api/rhythm';
import { routineApi, type Goal, type RoutineItem } from '@/api/routine';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { usersApi } from '@/api/users';
import { creditDay } from '@/features/routine/credit';
import { createVars, draftOfStarter, periodGoal } from '@/features/routine/draft';
import { createGoal, createItem, orderItems, pauseItem, planItem, resumeItem, setDay } from '@/features/routine/mutations';
import { FIRST_STARTERS } from '@/features/routine/starters';
import { saveProfile } from '@/features/settings/mutations';
import { shiftDay, today } from '@/features/shared/dates';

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


const { email, password } = testAccount(`e2e.routine.${Date.now()}@example.com`, 'Quiet-dawn24');
const t = today();
const now = new Date().toISOString();

let quran: RoutineItem;
let five: RoutineItem;

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await openAccount(email, password);
  await onboardOnce({ displayName: 'Aisha', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
});

/** What choosing a small routine sends, and everything Today, Plan and Rhythm read back from it. */
describe('a routine, from the first choice to Rhythm', () => {
  it('saves what the start page sends, with the goal that goes with a month of it', async () => {
    const starter = (id: string) => draftOfStarter(FIRST_STARTERS.find((s) => s.id === id)!, [], 'month');
    const [a, b] = [starter('quran'), starter(FIRST_STARTERS.find((s) => s.kind === 'PRAYERS')!.id)];
    quran = await send(createItem, createVars(a, [], t, now));
    five = await send(createItem, createVars(b, [quran], t, now));
    const goal = await send<unknown, Goal>(createGoal as never, periodGoal(a, quran.id, t, now));
    expect(quran).toMatchObject({ kind: 'QURAN', name: a.name, spans: [{ unit: a.unit, target: a.target, startDate: t, endDate: null }] });
    expect(goal).toMatchObject({ kind: 'KEEP', title: 'Quran for a month', value: 0, itemId: quran.id });
    expect((await routineApi.items()).map((i) => i.id)).toEqual([quran.id, five.id]);
    expect(await routineApi.goals()).toHaveLength(1);
  });

  it('keeps a tick on its day, counts it once however often it is sent, and moves the goal', async () => {
    const vars = { itemId: quran.id, date: t, amount: quran.spans[0]!.target, unit: quran.spans[0]!.unit, steps: [], raise: true, total: quran.spans[0]!.target, kind: 'QURAN' as const };
    await send(setDay, vars);
    await send(setDay, vars);
    const summary = await trackingSummaryApi.day(t);
    expect(creditDay(quran, t, summary)).toMatchObject({ kept: true });
    expect((await routineApi.goals())[0]).toMatchObject({ value: 1 });
  });

  it('never lets a tick made without the day take away what is on it', async () => {
    const day = shiftDay(t, -1);
    const vars = { itemId: quran.id, date: day, unit: quran.spans[0]!.unit, steps: [], total: 0, kind: 'QURAN' as const };
    await send(setDay, { ...vars, amount: 9, raise: false });
    expect(await send(setDay, { ...vars, amount: 1, raise: true })).toMatchObject({ amount: 9 });
    expect(await send(setDay, { ...vars, amount: 0, raise: false })).toMatchObject({ amount: 0 });
  });

  it('shows in Rhythm as this app counts it', async () => {
    const range = await rhythmApi.insights(shiftDay(t, -6), t, t);
    expect(range.routine?.items.find((i) => i.id === quran.id)).toMatchObject({ kept: 1, planned: 1, keptDays: [t] });
    expect((await rhythmApi.firstDay()).date).toBe(t);
  });

  it('takes another size from tomorrow without changing today, and a pause and back', async () => {
    const next = { ...quran.spans[0]!, target: quran.spans[0]!.target + 1 };
    const bigger = await send<unknown, RoutineItem>(planItem as never, { id: quran.id, from: shiftDay(t, 1), unit: next.unit, target: next.target, days: next.days, prayers: [], steps: [] });
    expect(bigger.spans.map((s) => s.target)).toEqual([next.target - 1, next.target]);
    await send(pauseItem, { id: five.id, from: shiftDay(t, 1) });
    const back = await send<unknown, RoutineItem>(resumeItem as never, { id: five.id, from: shiftDay(t, 1) });
    expect(back.spans.some((s) => s.endDate === null)).toBe(true);
  });

  it('keeps the order chosen', async () => {
    await send(orderItems, { ids: [five.id, quran.id] });
    expect((await routineApi.items()).map((i) => i.id)).toEqual([five.id, quran.id]);
  });
});

describe('the time ahead', () => {
  const save = (body: object) => send(saveProfile, { userId: 'me', body, before: {} as never });

  it('is saved with its date, and both go when it is hidden', async () => {
    expect(await usersApi.profile()).toMatchObject({ timeAhead: false, birthDate: null });
    expect(await save({ birthDate: '1990-05-02', timeAhead: true })).toMatchObject({ timeAhead: true, birthDate: '1990-05-02T00:00:00.000Z' });
    expect(await save({ birthDate: null, timeAhead: false })).toMatchObject({ timeAhead: false, birthDate: null });
  });
});
