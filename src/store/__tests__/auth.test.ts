import { AxiosError, type AxiosAdapter } from 'axios';
import { __setAdapterForTests, api } from '@/api/client';
import type { User } from '@/api/types';
import { tokenStore } from '@/services/tokens';
import { defineOfflineMutation, outbox } from '@/sync';
import { markReachable } from '@/sync/connection';
import { useAuthStore } from '../auth';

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

/** 'down': no answer; 'expired': the access token is refused (401) and so is the refresh. */
let mode: 'down' | 'expired' = 'expired';
const adapter: AxiosAdapter = async (config) => {
  const answer = (status: number, body: unknown) => {
    const response = { status, statusText: '', data: body, headers: {}, config };
    if (status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
    return response;
  };
  if (config.url === '/auth/logout') return answer(200, { success: true, data: null });
  if (mode === 'down') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  return answer(401, { success: false, error: { code: 'SESSION_EXPIRED', message: 'expired' } });
};

const remove = defineOfflineMutation<{ id: string }>({
  key: 'test.auth.delete',
  request: ({ id }) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${id}` }),
});

const user = { id: 'user-1', email: 'amina@example.com' } as User;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function signIn(): Promise<void> {
  await tokenStore.set({ accessToken: 'access-1', refreshToken: 'refresh-1' });
  useAuthStore.setState({ status: 'signedIn', user, reauth: null });
}

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
beforeEach(async () => {
  __setAdapterForTests(adapter);
  mode = 'expired';
  markReachable();
  await signIn();
});
afterEach(() => outbox.clear());

// B2
it('signs out with an expired session without opening "sign in again" or leaving later requests hanging', async () => {
  // A write saved while offline
  mode = 'down';
  outbox.attach('user-1');
  outbox.enqueue(remove, { id: 'a' });
  for (let i = 0; i < 5; i++) await tick();
  expect(outbox.pendingCount).toBe(1);

  // Back online, but the session has expired: the last try at sign-out is refused
  markReachable();
  mode = 'expired';
  let sheetShown = false;
  const unsubscribe = useAuthStore.subscribe((s) => {
    if (s.reauth) sheetShown = true;
  });
  const started = Date.now();
  await useAuthStore.getState().signOut();
  unsubscribe();
  expect(sheetShown).toBe(false);
  expect(Date.now() - started).toBeLessThan(3_000); // didn't sit out the 4 s drain
  expect(useAuthStore.getState().status).toBe('signedOut');
  expect(outbox.pendingCount).toBe(0);

  // Next account: a refused refresh shows the sheet again (nothing is stuck on the last one)
  await signIn();
  const request = api.get('/users/onboarding/status');
  for (let i = 0; i < 10 && !useAuthStore.getState().reauth; i++) await tick();
  expect(useAuthStore.getState().reauth).not.toBeNull();
  await useAuthStore.getState().signOut({ local: true });
  await expect(request).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
});

it('releases requests held by "sign in again" when signing out', async () => {
  const request = api.get('/users/onboarding/status');
  for (let i = 0; i < 10 && !useAuthStore.getState().reauth; i++) await tick();
  expect(useAuthStore.getState().reauth).not.toBeNull();

  await useAuthStore.getState().signOut();
  await expect(request).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
  expect(useAuthStore.getState().reauth).toBeNull();
});
