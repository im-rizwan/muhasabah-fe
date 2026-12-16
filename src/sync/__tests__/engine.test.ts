import { renderHook } from '@testing-library/react-native';
import { AxiosError, type AxiosAdapter } from 'axios';
import { __setAdapterForTests } from '@/api/client';
import { BACKOFF_MAX_MS, PARK_AFTER_ATTEMPTS } from '../classify';
import { markReachable, useSyncStatus } from '../connection';
import { outbox, retrySync, useSyncEngine } from '../engine';
import { defineOfflineMutation } from '../registry';

const mockOrder: string[] = [];

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('../definitions', () => {
  mockOrder.push('definitions');
  return {};
});

let serverUp = true;
const adapter: AxiosAdapter = async (config) => {
  const response = { status: serverUp ? 200 : 500, statusText: '', data: { success: serverUp, data: {} }, headers: {}, config };
  if (!serverUp) throw new AxiosError('fail', undefined, config, undefined, response);
  return response;
};

const remove = defineOfflineMutation<{ id: string }>({
  key: 'test.engine.delete',
  request: ({ id }) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${id}` }),
});

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
beforeEach(() => {
  __setAdapterForTests(adapter);
  serverUp = true;
});
afterEach(() => {
  outbox.clear();
  markReachable();
  jest.useRealTimers();
});

// B4
it('registers every offline mutation before the queue starts sending', async () => {
  const attach = jest.spyOn(outbox, 'attach').mockImplementation(() => {
    mockOrder.push('attach');
  });
  const { unmount } = await renderHook(() => useSyncEngine('user-1'));
  expect(mockOrder).toEqual(['definitions', 'attach']);
  await unmount();
  attach.mockRestore();
});

// N10
it('reports that writes are kept in memory only when the device storage is unavailable', () => {
  expect(useSyncStatus.getState().storedOnDevice).toBe(false);
});

// N5
it('resets the sync status on sign-out, so it doesn’t carry over to the next account', () => {
  useSyncStatus.setState({ state: 'error', lastSyncedAt: 12_345, needsAttention: 2 });
  outbox.clear();
  expect(useSyncStatus.getState()).toMatchObject({ state: 'online', lastSyncedAt: null, needsAttention: 0, pendingCount: 0 });
});

// N3
it('counts parked writes as needing attention, and Retry sends them', async () => {
  jest.useFakeTimers();
  serverUp = false;
  outbox.attach('user-1');
  outbox.enqueue(remove, { id: 'a' });
  for (let i = 0; i < PARK_AFTER_ATTEMPTS + 1; i++) await jest.advanceTimersByTimeAsync(BACKOFF_MAX_MS * 1.5);
  expect(useSyncStatus.getState()).toMatchObject({ pendingCount: 1, needsAttention: 1, state: 'error' });

  serverUp = true;
  await retrySync();
  expect(useSyncStatus.getState()).toMatchObject({ pendingCount: 0, needsAttention: 0, state: 'online' });
});
