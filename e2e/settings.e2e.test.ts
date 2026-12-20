import type { AxiosAdapter } from 'axios';
import { authApi } from '@/api/auth';
import { __setAdapterForTests, http, setSessionExpiredHandler } from '@/api/client';
import { toApiError, type ApiError } from '@/api/errors';
import { healthApi } from '@/api/health';
import { prayerTimesApi } from '@/api/prayer-times';
import type { Envelope, User } from '@/api/types';
import { referenceApi, usersApi } from '@/api/users';
import { __resetConnectionCheckForTests, checkConnectionNow, useConnectionCheck } from '@/features/settings/connection';
import { beforeOf, saveProfile, type SaveProfileVars } from '@/features/settings/mutations';
import { formOf, profileBody, profileErrors } from '@/features/settings/profile';
import { savePrayerConfig } from '@/features/prayer-times/mutations';
import { tokenStore } from '@/services/tokens';
import { useAuthStore } from '@/store/auth';
import type { OfflineMutationDefinition, OutboxRequest } from '@/sync';
import { onboardOnce, openAccount, testAccount } from './account';
import { latestOtp } from './db';
import { isProd } from './target';
import { nodeHttpAdapter } from './node-adapter';

/**
 * Settings (module 13/14) against the real backend: every endpoint its
 * screens use (GET /users/profile, PUT /users/profile through the profile
 * save's own request, GET /reference/countries, GET /prayer-times/config and
 * /today, GET /health and /health/db), and what the backend does with a
 * profile save that the screens rely on.
 */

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

/** The shared node adapter turns an empty (204) body into null, where axios in the app gives ''. */
const adapter: AxiosAdapter = async (config) => {
  const res = await nodeHttpAdapter(config);
  return res.data === null ? { ...res, data: '' } : res;
};

const fails = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('expected a failure');
    },
    (e: unknown) => toApiError(e)
  );

/** Sends a write as the outbox does: the definition's own request, through the same instance, with an Idempotency-Key. */
async function sendRequest<T>(req: OutboxRequest): Promise<T> {
  try {
    const res = await http.request<Envelope<T>>({ method: req.method, url: req.path, data: req.body, headers: { 'Idempotency-Key': `e2e-${Math.random()}` } });
    return res.data?.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}
function send<V, T = unknown>(def: OfflineMutationDefinition<V, any>, vars: V): Promise<T> {
  return sendRequest<T>(def.request(vars, { clientId: 'e2e' }));
}

const stamp = Date.now();
const { email, password } = testAccount(`e2e.settings.${stamp}@example.com`, 'Quiet-dawn24');
let me: User;

const save = (body: SaveProfileVars['body']) => send<SaveProfileVars, User>(saveProfile, { userId: me.id, body, before: beforeOf(me) });

beforeAll(async () => {
  __setAdapterForTests(adapter);
  setSessionExpiredHandler(null);
  await openAccount(email, password);
  me = await onboardOnce({ displayName: 'Āʼishah Rahman', age: 29, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 });
  useAuthStore.setState({ user: me, status: 'signedIn' });
});

afterAll(async () => {
  // Production's test account is never deleted
  if (!isProd) {
    await authApi.initiateDeletion(password!).catch(() => undefined);
    await authApi.confirmDeletion(latestOtp(email, 'ACCOUNT_DELETION')).catch(() => undefined);
  }
  await tokenStore.clear();
});

describe('Profile against the real API', () => {
  it('reads what onboarding saved, as the form shows it', async () => {
    const profile = await usersApi.profile();
    expect(formOf(profile)).toEqual({ displayName: 'Āʼishah Rahman', age: '29', city: 'Pune', country: 'India' });
    expect(profile).toMatchObject({ latitude: 18.52, longitude: 73.86, timezone: 'Asia/Kolkata' });
    me = profile;
  });

  it('offers the countries the chooser lists', async () => {
    const countries = await referenceApi.countries();
    expect(countries.find((c) => c.code === 'IN')).toMatchObject({ name: 'India' });
  });

  it('saves only what changed: a new name and age', async () => {
    const body = profileBody(me, { ...formOf(me), displayName: '  Aisha   Rahman ', age: '30' }, null)!;
    expect(body).toEqual({ displayName: 'Aisha Rahman', age: 30 });
    me = await save(body);
    expect(me).toMatchObject({ displayName: 'Aisha Rahman', age: 30, city: 'Pune', latitude: 18.52 });
  });

  it('a cleared age is forgotten (null, which the backend takes though its spec types a number)', async () => {
    me = await save(profileBody(me, { ...formOf(me), age: '' }, null)!);
    expect(me.age).toBeNull();
    await expect(usersApi.profile()).resolves.toMatchObject({ age: null });
  });

  it('a new city with its coordinates: the time zone follows them', async () => {
    const body = profileBody(me, { ...formOf(me), city: 'London', country: 'United Kingdom' }, { latitude: 51.5072, longitude: -0.1276 })!;
    me = await save(body);
    expect(me).toMatchObject({ city: 'London', country: 'United Kingdom', latitude: 51.51, longitude: -0.13, timezone: 'Europe/London' });
  });

  it('prayer times follow the new place from today', async () => {
    await send(savePrayerConfig, { calculationMode: 'AUTOMATIC', apiMethod: 'MWL' });
    await expect(prayerTimesApi.config()).resolves.toMatchObject({ calculationMode: 'AUTOMATIC' });
    await expect(prayerTimesApi.today()).resolves.toMatchObject({ timezone: 'Europe/London', source: 'API' });
    me = await save(profileBody(me, { ...formOf(me), city: 'Honolulu', country: 'United States' }, { latitude: 21.31, longitude: -157.86 })!);
    await expect(prayerTimesApi.today()).resolves.toMatchObject({ timezone: 'Pacific/Honolulu' });
  });

  it('a new city that couldn’t be looked up: the old coordinates and time zone are cleared, never kept with it', async () => {
    me = await save(profileBody(me, { ...formOf(me), city: 'Mumbai', country: 'India' }, null)!);
    expect(me).toMatchObject({ city: 'Mumbai', latitude: null, longitude: null, timezone: null });
    // Calculated times then ask for the place again (PT-No-location)
    expect(await fails(prayerTimesApi.today())).toMatchObject({ status: 400 });
    me = await save(profileBody(me, formOf(me), { latitude: 19.08, longitude: 72.88 })!);
    expect(me).toMatchObject({ latitude: 19.08, timezone: 'Asia/Kolkata' });
  });

  it('agrees with the form’s checks: what it refuses, the API refuses (422), and the save rolls back', async () => {
    const form = { ...formOf(me), displayName: 'Aisha 2' };
    expect(profileErrors(form).displayName).toBeDefined();
    const vars: SaveProfileVars = { userId: me.id, body: { displayName: 'Aisha 2' }, before: beforeOf(me) };
    const error: ApiError = await fails(send(saveProfile, vars));
    expect(error).toMatchObject({ status: 422, code: 'VALIDATION_ERROR' });
    expect(await fails(save({ age: 4 }))).toMatchObject({ status: 422 });
    // What the outbox does with the refusal: drop it, and take the server's account
    useAuthStore.setState({ user: { ...me, displayName: 'Aisha 2' } });
    await expect(saveProfile.onConflict!(error, { request: saveProfile.request(vars, { clientId: 'e2e' }), vars })).resolves.toBeNull();
    expect(useAuthStore.getState().user?.displayName).toBe('Aisha Rahman');
  });

  it('a name in another script', async () => {
    me = await save({ displayName: 'عائشة رحمان' });
    expect(me.displayName).toBe('عائشة رحمان');
  });
});

describe('Connection against the real API', () => {
  beforeEach(() => __resetConnectionCheckForTests());

  it('the server and the saved data both answer: working', async () => {
    await expect(healthApi.server()).resolves.toMatchObject({ status: 'ok' });
    await expect(healthApi.data()).resolves.toMatchObject({ status: 'ok', database: 'connected' });
    await checkConnectionNow();
    expect(useConnectionCheck.getState()).toMatchObject({ checking: false, server: 'working', data: 'working', serverDownSince: null, dataDownSince: null });
  });
});
