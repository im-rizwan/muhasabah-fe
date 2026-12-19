import { renderHook } from '@testing-library/react-native';
import { AxiosError, type AxiosAdapter } from 'axios';
import { AppState, type AppStateStatus } from 'react-native';
import { __setAdapterForTests } from '@/api/client';
import { __setValidationModeForTests } from '@/api/validation';
import { __resetWakeForTests, COLD_AFTER_MS, noteServerAnswered } from '@/api/wake';
import { toast } from '@/components/ui/Toast';
import { PARKED_RETRY_MS } from '../classify';
import { markReachable, markUnreachable, useSyncStatus } from '../connection';
import { outbox, retrySync, SYNC_MESSAGES, useSyncEngine } from '../engine';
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
let sends = 0;
/** Paths the server always fails (a bug one payload triggers), even while it is up. */
const poison = new Set<string>();
const adapter: AxiosAdapter = async (config) => {
  if (config.method?.toUpperCase() === 'DELETE') sends += 1;
  const ok = serverUp && !poison.has(config.url ?? '');
  const response = { status: ok ? 200 : 500, statusText: '', data: { success: ok, data: {} }, headers: {}, config };
  if (!ok) throw new AxiosError('fail', undefined, config, undefined, response);
  return response;
};

const remove = defineOfflineMutation<{ id: string }>({
  key: 'test.engine.delete',
  request: ({ id }) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${id}` }),
});

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
// The queue's mechanics, with stand-in answers (a DELETE answered 200, bare 500s):
// the response contract is tested in api/__tests__/validation.test.ts and e2e/.
beforeAll(() => __setValidationModeForTests('off'));
afterAll(() => __setValidationModeForTests('default'));
beforeEach(() => {
  __setAdapterForTests(adapter);
  serverUp = true;
  sends = 0;
  poison.clear();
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

it('retries the queue as soon as the server answers after sleeping, not on every answer', async () => {
  __resetWakeForTests({ answeredAt: 1_000 });
  const retry = jest.spyOn(outbox, 'retry').mockResolvedValue(undefined);
  const { unmount } = await renderHook(() => useSyncEngine('user-1'));
  retry.mockClear();
  noteServerAnswered(2_000);
  expect(retry).not.toHaveBeenCalled();
  noteServerAnswered(2_000 + COLD_AFTER_MS + 1);
  expect(retry).toHaveBeenCalledTimes(1);
  await unmount();
  noteServerAnswered(10 * COLD_AFTER_MS);
  expect(retry).toHaveBeenCalledTimes(1);
  retry.mockRestore();
  __resetWakeForTests();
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

/** Server down until the queued write parks: about 4 minutes of backoff (±20%). */
async function parkWhileDown(): Promise<void> {
  serverUp = false;
  outbox.enqueue(remove, { id: 'a' });
  for (let i = 0; i < 14 && !outbox.parkedCount; i++) await jest.advanceTimersByTimeAsync(30_000);
  expect(outbox.parkedCount).toBe(1);
}

// N3
it('counts parked writes as needing attention, and Retry sends them', async () => {
  jest.useFakeTimers();
  outbox.attach('user-1');
  await parkWhileDown();
  expect(useSyncStatus.getState()).toMatchObject({ pendingCount: 1, needsAttention: 1, state: 'error' });

  serverUp = true;
  await retrySync();
  expect(useSyncStatus.getState()).toMatchObject({ pendingCount: 0, needsAttention: 0, state: 'online' });
});

// R1
describe('parked writes are sent again without the person doing anything', () => {
  let show: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    show = jest.spyOn(toast, 'show').mockImplementation(() => undefined as never);
  });
  afterEach(() => show.mockRestore());

  const syncErrors = () => show.mock.calls.filter(([options]) => options.message === SYNC_MESSAGES.syncError).length;

  it('server 500s until the write parks, then recovers: the write is sent without the person doing anything', async () => {
    const { unmount } = await renderHook(() => useSyncEngine('user-1'));
    await parkWhileDown();
    const tried = sends;

    serverUp = true;
    await jest.advanceTimersByTimeAsync(PARKED_RETRY_MS);
    expect(sends).toBe(tried + 1);
    expect(useSyncStatus.getState()).toMatchObject({ pendingCount: 0, needsAttention: 0, state: 'online' });
    await unmount();
  });

  it('sends parked writes when the app starts (attach)', async () => {
    outbox.attach('user-1');
    await parkWhileDown();
    outbox.detach();

    serverUp = true;
    const { unmount } = await renderHook(() => useSyncEngine('user-1'));
    await jest.advanceTimersByTimeAsync(0);
    expect(outbox.pendingCount).toBe(0);
    await unmount();
  });

  it('sends parked writes when the connection returns', async () => {
    const { unmount } = await renderHook(() => useSyncEngine('user-1'));
    await parkWhileDown();

    markUnreachable();
    serverUp = true;
    markReachable(); // what a /health answer does
    await jest.advanceTimersByTimeAsync(0);
    expect(outbox.pendingCount).toBe(0);
    await unmount();
  });

  it('sends parked writes when the app comes to the foreground', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const { unmount } = await renderHook(() => useSyncEngine('user-1'));
    const onChange = listen.mock.calls.at(-1)?.[1] as ((state: AppStateStatus) => void) | undefined;
    expect(onChange).toBeDefined();
    await parkWhileDown();

    serverUp = true;
    onChange?.('background');
    onChange?.('active');
    await jest.advanceTimersByTimeAsync(0);
    expect(outbox.pendingCount).toBe(0);
    await unmount();
  });

  it('shows the sync error when a write parks, not only at the first failure, and stays calm after', async () => {
    const { unmount } = await renderHook(() => useSyncEngine('user-1'));
    await parkWhileDown();
    expect(syncErrors()).toBe(2); // the first failure, then the park

    // Still down: the slow retry fails and parks it again, quietly
    await jest.advanceTimersByTimeAsync(PARKED_RETRY_MS);
    for (let i = 0; i < 14 && !outbox.parkedCount; i++) await jest.advanceTimersByTimeAsync(30_000);
    expect(outbox.parkedCount).toBe(1);
    expect(syncErrors()).toBe(2);
    expect(outbox.pendingCount).toBe(1);
    await unmount();
  });

  // Second re-review N1: other writes now go while one backs off; their success doesn't mean it's fixed
  it('stays calm while a write keeps failing and other writes get through', async () => {
    const { unmount } = await renderHook(() => useSyncEngine('user-1'));
    poison.add('/tracking/prayers/daily/bad');
    outbox.enqueue(remove, { id: 'bad' });
    await jest.advanceTimersByTimeAsync(0);
    expect(syncErrors()).toBe(1);

    for (let i = 0; i < 5; i++) {
      outbox.enqueue(remove, { id: `ok-${i}` });
      await jest.advanceTimersByTimeAsync(10_000);
    }
    expect(outbox.pendingCount).toBe(1);
    expect(syncErrors()).toBe(1);

    // Fixed on the server: Retry sends it
    poison.clear();
    await retrySync();
    expect(outbox.pendingCount).toBe(0);
    await unmount();
  });
});
