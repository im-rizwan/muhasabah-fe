import { AxiosError, type AxiosAdapter } from 'axios';
import { __setAdapterForTests, refreshTokens } from '@/api/client';
import type { User } from '@/api/types';
import { secureStorage } from '@/services/secure-storage';
import { tokenStore } from '@/services/tokens';
import { outbox } from '@/sync';
import { markReachable } from '@/sync/connection';
import { useAuthStore } from '../auth';

/** Keychain writes (`set`) take this long, while removes are instant: expo-secure-store doesn't order its calls. */
let mockSetDelayMs = 0;
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => {
        if (mockSetDelayMs) await new Promise((resolve) => setTimeout(resolve, mockSetDelayMs));
        store.set(k, v);
      },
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

/** A slow /auth/refresh (the server waking up), answered by hand; /auth/logout records the token it ends. */
let releaseRefresh: () => void = () => undefined;
let loggedOut: string[] = [];
/** When set, /auth/logout waits for this before answering. */
let logoutGate: Promise<void> | null = null;
const adapter: AxiosAdapter = async (config) => {
  const answer = (status: number, body: unknown) => {
    const response = { status, statusText: '', data: body, headers: {}, config };
    if (status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
    return response;
  };
  if (config.url === '/auth/logout') {
    loggedOut.push((JSON.parse(config.data as string) as { refreshToken: string }).refreshToken);
    if (logoutGate) await logoutGate;
    return answer(200, { success: true, data: null });
  }
  if (config.url === '/auth/refresh') {
    await new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    return answer(200, { success: true, data: { accessToken: 'access-2', refreshToken: 'refresh-2' } });
  }
  return answer(401, { success: false, error: { code: 'TOKEN_EXPIRED', message: 'expired' } });
};

const user = { id: 'user-1', email: 'amina@example.com' } as User;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  __setAdapterForTests(adapter);
  markReachable();
  loggedOut = [];
  await tokenStore.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
  useAuthStore.setState({ status: 'signedIn', user, reauth: null });
});
afterEach(() => {
  mockSetDelayMs = 0;
  logoutGate = null;
  outbox.clear();
  jest.useRealTimers();
});

// R5
it('sign-out waits for a refresh still out, then logs out with the rotated refresh token', async () => {
  const refresh = refreshTokens(); // e.g. started by the last try to send queued writes
  await tick();
  const signingOut = useAuthStore.getState().signOut();
  await tick();
  expect(loggedOut).toEqual([]); // still waiting for the refresh

  releaseRefresh();
  await refresh;
  await signingOut;
  expect(loggedOut).toEqual(['refresh-2']);
  expect(tokenStore.get()).toBeNull();
  expect(await secureStorage.get('muhasabah.refreshToken')).toBeNull();
  expect(useAuthStore.getState().status).toBe('signedOut');
});

it('a refresh that answers after sign-out cleared the session writes nothing back', async () => {
  const refresh = refreshTokens();
  await tick();
  await useAuthStore.getState().signOut({ local: true }); // e.g. leaving "sign in again": no server call to wait for
  expect(tokenStore.get()).toBeNull();

  releaseRefresh();
  await expect(refresh).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
  expect(tokenStore.get()).toBeNull();
  expect(await secureStorage.get('muhasabah.refreshToken')).toBeNull();
  expect(await tokenStore.load()).toBeNull();
});

// Second re-review N3
it('sign-out waits only a few seconds for a refresh that hangs, and its late answer writes nothing back', async () => {
  jest.useFakeTimers();
  const refresh = refreshTokens(); // the server is waking: no answer for up to 30 s
  refresh.catch(() => undefined);
  await jest.advanceTimersByTimeAsync(0);
  let signedOut = false;
  void useAuthStore
    .getState()
    .signOut()
    .then(() => (signedOut = true));

  await jest.advanceTimersByTimeAsync(5_000);
  expect(signedOut).toBe(true);
  expect(loggedOut).toEqual(['refresh-1']); // best effort with the token it has
  expect(tokenStore.get()).toBeNull();

  releaseRefresh();
  await expect(refresh).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
  expect(tokenStore.get()).toBeNull();
  expect(await secureStorage.get('muhasabah.refreshToken')).toBeNull();
  expect(await tokenStore.load()).toBeNull();
});

// Third re-review, note 4
it('keeps keychain writes in the order they were made, so a clear is never undone by an earlier set', async () => {
  await tokenStore.clear();
  mockSetDelayMs = 50;
  const setting = tokenStore.set({ accessToken: 'access-9', refreshToken: 'refresh-9' });
  await tokenStore.clear();
  await setting;
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect(tokenStore.get()).toBeNull();
  expect(await secureStorage.get('muhasabah.refreshToken')).toBeNull();
  expect(await secureStorage.get('muhasabah.accessToken')).toBeNull();
});

it('a refresh that answers while the server logout is out stores nothing, even with a slow keychain', async () => {
  jest.useFakeTimers();
  mockSetDelayMs = 50;
  let releaseLogout: () => void = () => undefined;
  logoutGate = new Promise<void>((resolve) => {
    releaseLogout = resolve;
  });
  const refresh = refreshTokens();
  refresh.catch(() => undefined);
  await jest.advanceTimersByTimeAsync(0);
  let signedOut = false;
  void useAuthStore
    .getState()
    .signOut()
    .then(() => (signedOut = true));

  await jest.advanceTimersByTimeAsync(3_500); // past the wait for the refresh: the logout is out
  expect(loggedOut).toEqual(['refresh-1']);
  expect(signedOut).toBe(false);

  releaseRefresh(); // the rotated pair comes back now
  await jest.advanceTimersByTimeAsync(0);
  releaseLogout();
  await jest.advanceTimersByTimeAsync(1_000); // every keychain write has landed
  expect(signedOut).toBe(true);
  await expect(refresh).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
  expect(tokenStore.get()).toBeNull();
  expect(await secureStorage.get('muhasabah.refreshToken')).toBeNull();
  expect(await secureStorage.get('muhasabah.accessToken')).toBeNull();
});
