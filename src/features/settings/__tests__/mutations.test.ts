import { AxiosError, type AxiosAdapter } from 'axios';
import { __serverAnswersForTests, __setAdapterForTests } from '@/api/client';
import { ApiError } from '@/api/errors';
import { prayerTimesKeys } from '@/api/prayer-times';
import { queryClient } from '@/api/query-client';
import type { User } from '@/api/types';
import { queryKeys, usersApi } from '@/api/users';
import { __resetWakeForTests } from '@/api/wake';
import { timesCache } from '@/features/prayer-times/device-cache';
import { TIMES } from '@/features/today/test-utils';
import { useAuthStore } from '@/store/auth';
import { useToastStore } from '@/components/ui/Toast';
import { outbox, setSyncOwnerResolver, SYNC_MESSAGES } from '@/sync';
import { markReachable } from '@/sync/connection';
import { beforeOf, saveProfile, type SaveProfileVars } from '../mutations';

__serverAnswersForTests();

jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/services/secure-storage', () => ({
  secureStorage: { get: async () => null, set: async () => undefined, remove: async () => undefined },
}));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

const user: User = {
  id: 'u1',
  email: 'aisha@example.com',
  isEmailVerified: true,
  displayName: 'Āʼishah Rahman',
  age: 29,
  city: 'Pune',
  country: 'India',
  isOnboarded: true,
  latitude: 18.52,
  longitude: 73.86,
  timezone: 'Asia/Kolkata',
  lastLoginAt: null,
  isActive: true,
  createdAt: '2026-10-01T09:00:00.000Z',
  updatedAt: '2026-12-14T09:00:00.000Z',
};

const vars = (body: SaveProfileVars['body']): SaveProfileVars => ({ userId: 'u1', body, before: beforeOf(user) });
const ctx = { clientId: 'local-1' };

beforeEach(() => {
  useAuthStore.setState({ user, status: 'signedIn' });
});
afterEach(() => {
  outbox.detach();
  outbox.clear();
  setSyncOwnerResolver(null);
  markReachable();
  queryClient.clear();
  timesCache.clear();
  useAuthStore.setState({ user: null, status: 'signedOut' });
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

describe('saving the profile', () => {
  it('is one PUT /users/profile with what changed, never reordered with onboarding', () => {
    expect(saveProfile.key).toBe('users.profile');
    expect(saveProfile.orderGroup).toBe('user-profile');
    expect(saveProfile.request(vars({ displayName: 'Aisha', age: null }), ctx)).toEqual({ method: 'PUT', path: '/users/profile', body: { displayName: 'Aisha', age: null } });
  });

  it('shows on the profile at once, and refreshes it (and prayer times, after a move) once sent', () => {
    const [opt] = saveProfile.optimistic!;
    expect(opt!.queryKey(vars({}))).toEqual(queryKeys.profile);
    expect(opt!.update(user, vars({ city: 'Mumbai', country: 'India' }), ctx)).toMatchObject({ city: 'Mumbai', latitude: null });
    // Never makes a profile out of nothing
    expect(opt!.update(undefined, vars({ displayName: 'Aisha' }), ctx)).toBeUndefined();
    expect(saveProfile.invalidate!(vars({ displayName: 'Aisha' }))).toEqual([queryKeys.profile]);
    expect(saveProfile.invalidate!(vars({ city: 'Mumbai', country: 'India' }))).toEqual([queryKeys.profile, prayerTimesKeys.all]);
  });

  it('takes the server’s account once sent, time zone and all; a move forgets the old place’s times', () => {
    timesCache.set(TIMES);
    const answer = { ...user, city: 'London', country: 'United Kingdom', latitude: 51.51, longitude: -0.13, timezone: 'Europe/London' };
    saveProfile.onSuccess!(answer, vars({ city: 'London', country: 'United Kingdom', latitude: 51.51, longitude: -0.13 }), { ...ctx, queryClient, existing: false });
    expect(useAuthStore.getState().user).toMatchObject({ city: 'London', timezone: 'Europe/London' });
    expect(timesCache.get()).toBeNull();
  });

  it('a name change keeps the times this phone has', () => {
    timesCache.set(TIMES);
    saveProfile.onSuccess!({ ...user, displayName: 'Aisha' }, vars({ displayName: 'Aisha' }), { ...ctx, queryClient, existing: false });
    expect(useAuthStore.getState().user?.displayName).toBe('Aisha');
    expect(timesCache.get()?.times).toEqual(TIMES);
  });

  it('never touches another account signed in since', () => {
    useAuthStore.setState({ user: { ...user, id: 'u2', displayName: 'Yusuf' } });
    saveProfile.onSuccess!({ ...user, displayName: 'Aisha' }, vars({ displayName: 'Aisha' }), { ...ctx, queryClient, existing: false });
    expect(useAuthStore.getState().user?.displayName).toBe('Yusuf');
  });

  it('refused: rolled back, the account back to what the server holds', async () => {
    useAuthStore.setState({ user: { ...user, displayName: 'Aisha' } });
    jest.spyOn(usersApi, 'profile').mockResolvedValue({ ...user, displayName: 'Āʼishah R' });
    const error = new ApiError(422, 'VALIDATION_ERROR', 'Invalid');
    await expect(saveProfile.onConflict!(error, { request: saveProfile.request(vars({ displayName: 'Aisha' }), ctx), vars: vars({ displayName: 'Aisha' }) })).resolves.toBeNull();
    expect(useAuthStore.getState().user?.displayName).toBe('Āʼishah R');
  });

  it('refused while the profile can’t be read: back to what it was before', async () => {
    useAuthStore.setState({ user: { ...user, displayName: 'Aisha', city: 'Mumbai', latitude: null } });
    jest.spyOn(usersApi, 'profile').mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline'));
    const v = vars({ displayName: 'Aisha', city: 'Mumbai' });
    await expect(saveProfile.onConflict!(new ApiError(422, 'VALIDATION_ERROR', 'Invalid'), { request: saveProfile.request(v, ctx), vars: v })).resolves.toBeNull();
    expect(useAuthStore.getState().user).toMatchObject({ displayName: 'Āʼishah Rahman', city: 'Pune', latitude: 18.52 });
  });

  it('through the outbox and the app’s client: sent once, checked against the contract, the account and cache follow', async () => {
    __resetWakeForTests({ answeredAt: Date.now() });
    const sent: unknown[] = [];
    const answer = { ...user, displayName: 'Aisha', updatedAt: '2026-12-14T10:00:00.000Z' };
    const adapter: AxiosAdapter = async (config) => {
      sent.push({ method: config.method, url: config.url, body: JSON.parse(String(config.data)), key: config.headers?.['Idempotency-Key'] });
      return { status: 200, statusText: 'OK', data: { success: true, data: answer, message: 'Profile updated successfully' }, headers: {}, config };
    };
    __setAdapterForTests(adapter);
    queryClient.setQueryData(queryKeys.profile, user);
    setSyncOwnerResolver(() => 'u1');
    const { entryId } = outbox.enqueue(saveProfile, vars({ displayName: 'Aisha' }));
    expect(queryClient.getQueryData<User>(queryKeys.profile)?.displayName).toBe('Aisha');
    outbox.attach('u1');
    await outbox.waitFor(entryId!);
    expect(sent).toEqual([{ method: 'put', url: '/users/profile', body: { displayName: 'Aisha' }, key: expect.any(String) }]);
    expect(useAuthStore.getState().user).toMatchObject({ displayName: 'Aisha', updatedAt: '2026-12-14T10:00:00.000Z' });
  });

  it('a 422 through the outbox: dropped and rolled back, with the calm toast', async () => {
    __resetWakeForTests({ answeredAt: Date.now() });
    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/users/profile' && config.method === 'get') {
        return { status: 200, statusText: 'OK', data: { success: true, data: user }, headers: {}, config };
      }
      const response = { status: 422, statusText: '', data: { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid', details: [] } }, headers: {}, config };
      throw new AxiosError('fail', undefined, config, undefined, response);
    };
    __setAdapterForTests(adapter);
    queryClient.setQueryData(queryKeys.profile, user);
    useAuthStore.setState({ user: { ...user, displayName: 'Aisha' } });
    setSyncOwnerResolver(() => 'u1');
    const { entryId } = outbox.enqueue(saveProfile, vars({ displayName: 'Aisha' }));
    outbox.attach('u1');
    await expect(outbox.waitFor(entryId!)).rejects.toBeDefined();
    expect(useAuthStore.getState().user?.displayName).toBe('Āʼishah Rahman');
    expect(useToastStore.getState().current?.message).toBe(SYNC_MESSAGES.rejected);
  });
});
