import { AxiosError, type AxiosAdapter } from 'axios';
import { __setAdapterForTests } from '@/api/client';
import type { User } from '@/api/types';
import { __resetWakeForTests } from '@/api/wake';
import { lastActiveStore, sessionUserStore, SESSION_LIFETIME_MS, tokenStore } from '@/services/tokens';
import { outbox } from '@/sync';
import { markReachable } from '@/sync/connection';
import { BOOT_GRACE_MS, useAuthStore } from '../auth';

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
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

/**
 * How the server answers /auth/session:
 * - ok: the account (the server's newer copy)
 * - down: no answer at all (offline)
 * - expired: 401, and the refresh is refused too
 * - hold: held until `release()` (a cold start), then answers like `ok`
 * - outage: our API's own 503
 */
let mode: 'ok' | 'down' | 'expired' | 'hold' | 'outage' = 'ok';
let sessionCalls = 0;
/** Every /auth/session request, answered or not */
let sessionTries = 0;
let release: () => void = () => undefined;

// A whole account as the server sends it: answers are checked against the API contract in tests
const kept: User = {
  id: 'user-1',
  email: 'amina@example.com',
  isEmailVerified: true,
  displayName: 'Amina',
  age: null,
  city: 'Pune',
  country: 'India',
  isOnboarded: true,
  latitude: 18.52,
  longitude: 73.86,
  timezone: 'Asia/Kolkata',
  lastLoginAt: null,
  isActive: true,
  createdAt: '2026-12-18T09:51:31.990Z',
  updatedAt: '2026-12-18T09:51:32.077Z',
} as User;
const fresh: User = { ...kept, displayName: 'Amina K.' };

const adapter: AxiosAdapter = async (config) => {
  const answer = (status: number, body: unknown) => {
    const response = { status, statusText: '', data: body, headers: {}, config };
    if (status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
    return response;
  };
  if (config.url === '/auth/logout') return answer(200, { success: true, data: null });
  if (config.url === '/auth/session') sessionTries += 1;
  if (mode === 'down') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  if (config.url === '/health') return answer(200, { status: 'ok' });
  if (mode === 'outage' && config.url === '/auth/session') {
    return answer(503, { success: false, error: { code: 'SERVICE_UNAVAILABLE', message: 'down' } });
  }
  if (mode === 'expired') return answer(401, { success: false, error: { code: 'SESSION_EXPIRED', message: 'expired' } });
  if (config.url === '/auth/session') {
    sessionCalls += 1;
    if (mode === 'hold') await new Promise<void>((resolve) => (release = resolve));
    return answer(200, { success: true, data: fresh });
  }
  return answer(200, { success: true, data: null });
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
async function until(check: () => boolean, tries = 50): Promise<void> {
  for (let i = 0; i < tries && !check(); i++) await tick();
}

/** A device signed in before: tokens in the keychain and, unless `withCopy` is false, the account kept with them. */
async function signedInBefore({ withCopy = true, lastActiveAt = Date.now() } = {}): Promise<void> {
  await tokenStore.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
  if (withCopy) await sessionUserStore.set(kept);
  await lastActiveStore.set(lastActiveAt);
}

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
beforeEach(async () => {
  __setAdapterForTests(adapter);
  __resetWakeForTests({ answeredAt: Date.now() });
  markReachable();
  mode = 'ok';
  sessionCalls = 0;
  sessionTries = 0;
  await useAuthStore.getState().signOut({ local: true });
  useAuthStore.setState({ status: 'booting', user: null, bootError: null, signedOutReason: null, sessionUnchecked: false });
});
afterEach(async () => {
  release();
  await useAuthStore.getState().signOut({ local: true });
  markReachable();
  outbox.clear();
  jest.useRealTimers();
});

it('shows Sign in when there is no session on the device', async () => {
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState().status).toBe('signedOut');
});

it('signs in with the server account when the session check answers, and keeps that copy', async () => {
  await signedInBefore();
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: fresh, sessionUnchecked: false });
  await until(() => false, 3);
  expect(await sessionUserStore.load()).toEqual(fresh);
});

it('opens on the device copy when offline, then takes the server account once the connection returns', async () => {
  await signedInBefore();
  mode = 'down';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: kept, sessionUnchecked: true, bootError: null });
  // Tokens are kept: nothing was signed out
  expect(tokenStore.get()).not.toBeNull();

  mode = 'ok';
  markReachable();
  await until(() => !useAuthStore.getState().sessionUnchecked);
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: fresh, sessionUnchecked: false });
  expect(await sessionUserStore.load()).toEqual(fresh);
});

it('opens on the device copy while a cold server holds the session check, and takes its answer later', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  await signedInBefore();
  mode = 'hold';
  const booting = useAuthStore.getState().boot();
  await jest.advanceTimersByTimeAsync(BOOT_GRACE_MS - 100);
  expect(useAuthStore.getState().status).toBe('booting');
  await jest.advanceTimersByTimeAsync(200);
  await booting;
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: kept, sessionUnchecked: true });

  release();
  await jest.advanceTimersByTimeAsync(0);
  expect(useAuthStore.getState()).toMatchObject({ user: fresh, sessionUnchecked: false });
  // One check, not one per retry: the launch check was kept, not sent again
  expect(sessionCalls).toBe(1);
});

it('keeps checking in the background while the server cannot be reached', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  await signedInBefore();
  mode = 'down';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState().sessionUnchecked).toBe(true);

  // Still offline after the first gap: asked again, still on the device copy
  await jest.advanceTimersByTimeAsync(5_000);
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: kept, sessionUnchecked: true });

  // The server answers on a later check, without the connection observer noticing first
  mode = 'ok';
  await jest.advanceTimersByTimeAsync(10_000);
  expect(useAuthStore.getState()).toMatchObject({ user: fresh, sessionUnchecked: false });
});

it('waits before checking again after the launch check fails offline (review-off note 2)', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  await signedInBefore();
  mode = 'down';
  await useAuthStore.getState().boot();
  await jest.advanceTimersByTimeAsync(100);
  expect(sessionTries).toBe(1);
  await jest.advanceTimersByTimeAsync(5_000);
  expect(sessionTries).toBe(2);
});

it('opens on the device copy when the server answers with an outage', async () => {
  await signedInBefore();
  mode = 'outage';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: kept, sessionUnchecked: true });
});

it('goes to Sign in when the session check is refused at launch, and forgets the device copy', async () => {
  await signedInBefore();
  mode = 'expired';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', signedOutReason: null });
  expect(tokenStore.get()).toBeNull();
  expect(await sessionUserStore.load()).toBeNull();
});

it('opens "sign in again" when a session opened offline is refused later', async () => {
  await signedInBefore();
  mode = 'down';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState().sessionUnchecked).toBe(true);

  mode = 'expired';
  markReachable();
  await until(() => useAuthStore.getState().reauth !== null);
  expect(useAuthStore.getState().reauth).toMatchObject({ email: kept.email });
  expect(useAuthStore.getState().status).toBe('signedIn');

  // "Forgot password?" leaves the sheet: signed out on this device
  await useAuthStore.getState().abandonReauth();
  expect(useAuthStore.getState().status).toBe('signedOut');
  expect(await sessionUserStore.load()).toBeNull();
});

it('keeps waiting on the Opening screen when offline with no copy of the account on the device', async () => {
  await signedInBefore({ withCopy: false });
  mode = 'down';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState().status).toBe('booting');
  expect(useAuthStore.getState().bootError).toMatchObject({ code: 'NETWORK_ERROR' });
});

it('away longer than a session lasts: waits for the answer, so an ended session shows "signed out"', async () => {
  await signedInBefore({ lastActiveAt: Date.now() - SESSION_LIFETIME_MS - 60_000 });
  mode = 'expired';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', signedOutReason: 'ended' });
});

it('away longer than a session lasts and offline: still opens on the device copy', async () => {
  await signedInBefore({ lastActiveAt: Date.now() - SESSION_LIFETIME_MS - 60_000 });
  mode = 'down';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedIn', user: kept, sessionUnchecked: true });
});

it('ignores a stored account without the fields the app relies on', async () => {
  await signedInBefore({ withCopy: false });
  const { secureStorage } = jest.requireMock('@/services/secure-storage') as typeof import('@/services/secure-storage');
  await secureStorage.set('muhasabah.sessionUser', JSON.stringify({ id: 'user-1' }));
  mode = 'down';
  await useAuthStore.getState().boot();
  expect(useAuthStore.getState().status).toBe('booting');
});

it('keeps the account with the session on sign-in and on changes, and forgets it on sign-out', async () => {
  await useAuthStore.getState().startSession({ user: kept, tokens: { accessToken: 'a', refreshToken: 'r' } } as never);
  expect(await sessionUserStore.load()).toEqual(kept);

  useAuthStore.getState().setUser({ ...kept, isOnboarded: false });
  expect(await sessionUserStore.load()).toMatchObject({ isOnboarded: false });

  await useAuthStore.getState().signOut({ local: true });
  expect(await sessionUserStore.load()).toBeNull();
});

it('stops checking in the background after sign-out', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  await signedInBefore();
  mode = 'down';
  await useAuthStore.getState().boot();
  await useAuthStore.getState().signOut({ local: true });

  mode = 'ok';
  const before = sessionCalls;
  await jest.advanceTimersByTimeAsync(120_000);
  markReachable();
  await jest.advanceTimersByTimeAsync(0);
  expect(sessionCalls).toBe(before);
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', user: null });
});
