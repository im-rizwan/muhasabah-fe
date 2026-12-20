import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { queryClient } from '@/api/query-client';
import { rhythmApi } from '@/api/rhythm';
import { trackingPrayerKeys } from '@/api/tracking-prayers';
import { outbox } from '@/sync';
import type { QueuedMutation } from '@/sync/types';
import { signIn } from '@/features/today/test-utils';
import { __resetRhythmCopiesForTests, useIsMissed, useRangeInsights, useUnseenWrites } from '../queries';
import { emptyInsights } from '../__testutils__/insights';

/**
 * Review-m6 note 1: a day logged on this device stays on the calendar once its
 * write is sent, until a read asked for after the send comes back, and for as
 * long as that read fails. Note 5: "not prayed" is known as soon as the
 * statuses arrive.
 */

type Listener = (e: { type: string; entry?: QueuedMutation }) => void;
interface FakeOutbox {
  entries: QueuedMutation[];
  lastSyncedAt: number | null;
  subscribe: (l: Listener) => () => void;
  emit: Listener;
}
// Built inside the factory: queries.ts subscribes as it loads, before this file's own lines run
jest.mock('@/sync', () => {
  const listeners: unknown[] = [];
  const fake = {
    entries: [] as unknown[],
    lastSyncedAt: null,
    subscribe(listener: unknown) {
      listeners.push(listener);
      return () => listeners.splice(listeners.indexOf(listener), 1);
    },
    emit(event: unknown) {
      for (const listener of [...listeners]) Reflect.apply(listener as never, undefined, [event]);
    },
  };
  return { ...jest.requireActual('@/sync'), outbox: fake };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

const mockOutbox = outbox as unknown as FakeOutbox;
const START = '2026-12-01';
const END = '2026-12-14';

const write: QueuedMutation = {
  id: 'w1',
  ownerId: 'user-1',
  kind: 'prayers.daily.create',
  method: 'POST',
  path: '/tracking/prayers/daily',
  body: { date: '2026-12-14', prayerName: 'FAJR', prayerStatusId: 'on-time' },
  idempotencyKey: 'k1',
  vars: {},
  clientId: 'c1',
  invalidate: [],
  createdAt: 0,
  attempts: 0,
  nextAttemptAt: 0,
  lastError: null,
};

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

// Date.now jumps by hand between steps (and keeps ticking): the hooks stamp sends and reads with it
const realNow = Date.now.bind(Date);
let offset = 0;
function at(iso: string) {
  offset = Date.parse(iso) - realNow();
}

beforeEach(() => {
  __resetRhythmCopiesForTests();
  queryClient.clear();
  mockOutbox.entries = [];
  signIn({ id: 'user-1' } as never);
  at('2026-12-14T08:00:00Z');
  jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
});
afterEach(() => {
  // Ends the cache's timers, so the run can finish
  queryClient.clear();
  jest.restoreAllMocks();
});

function useRange() {
  const query = useRangeInsights(START, END);
  const unseen = useUnseenWrites(START, END);
  return { query, unseen };
}

it('keeps a sent write over the range until a read asked for after the send lands', async () => {
  const read = jest.spyOn(rhythmApi, 'insights').mockResolvedValue(emptyInsights(START, END));
  mockOutbox.entries = [write];
  const { result } = await renderHook(useRange, { wrapper });
  await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
  expect(result.current.unseen.map((w) => w.id)).toEqual(['w1']);

  // The write is sent and leaves the queue; the answer on screen was asked for before that
  at('2026-12-14T08:01:00Z');
  await act(async () => {
    mockOutbox.entries = [];
    mockOutbox.emit({ type: 'changed' });
    mockOutbox.emit({ type: 'sent', entry: write });
  });
  expect(result.current.unseen.map((w) => w.id)).toEqual(['w1']);

  // A read that fails (the server down) leaves it laid over
  at('2026-12-14T08:02:00Z');
  // (a network failure gets one quiet retry, which fails too)
  read.mockRejectedValueOnce(new Error('down')).mockRejectedValueOnce(new Error('down'));
  await act(async () => {
    await result.current.query.refetch();
  });
  await waitFor(() => expect(result.current.query.isError).toBe(true));
  expect(result.current.unseen.map((w) => w.id)).toEqual(['w1']);

  // A read asked for after the send holds it: the overlay goes
  at('2026-12-14T08:03:00Z');
  await act(async () => {
    await result.current.query.refetch();
  });
  await waitFor(() => expect(result.current.unseen).toEqual([]));
  expect(read).toHaveBeenCalledTimes(4); // the first read, the failed one and its retry, the good one
});

it('a write the queue and the sent list both hold is laid over once', async () => {
  jest.spyOn(rhythmApi, 'insights').mockResolvedValue(emptyInsights(START, END));
  mockOutbox.entries = [write];
  const { result } = await renderHook(useRange, { wrapper });
  await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
  at('2026-12-14T08:01:00Z');
  await act(async () => mockOutbox.emit({ type: 'sent', entry: write }));
  expect(result.current.unseen.map((w) => w.id)).toEqual(['w1']);
});

it('forgets sent writes when the queue is reset (sign-out)', async () => {
  jest.spyOn(rhythmApi, 'insights').mockResolvedValue(emptyInsights(START, END));
  const { result } = await renderHook(useRange, { wrapper });
  await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
  at('2026-12-14T08:01:00Z');
  await act(async () => mockOutbox.emit({ type: 'sent', entry: write }));
  expect(result.current.unseen).toHaveLength(1);
  await act(async () => mockOutbox.emit({ type: 'reset' }));
  expect(result.current.unseen).toEqual([]);
});

it('knows "not prayed" as soon as the statuses arrive after the first render', async () => {
  const { result } = await renderHook(() => useIsMissed(), { wrapper });
  expect(result.current('missed-id')).toBe(false);
  await act(async () => {
    queryClient.setQueryData(trackingPrayerKeys.statuses, [
      { id: 'on-time', name: 'PRAYED_ON_TIME', label: 'Prayed on time', sortOrder: 1 },
      { id: 'missed-id', name: 'MISSED', label: 'Missed', sortOrder: 4 },
    ]);
  });
  await waitFor(() => expect(result.current('missed-id')).toBe(true));
  expect(result.current('on-time')).toBe(false);
});

it('rereview F3: the device copy shown before a fetch never gets a write it already holds laid over again', async () => {
  // Sent at 08:01, then the range is read at 08:02 (so the answer, and the device's copy of it, hold it)
  const read = jest.spyOn(rhythmApi, 'insights').mockResolvedValue(emptyInsights(START, END));
  at('2026-12-14T08:01:00Z');
  await act(async () => mockOutbox.emit({ type: 'sent', entry: write }));
  at('2026-12-14T08:02:00Z');
  const first = await renderHook(useRange, { wrapper });
  await waitFor(() => expect(first.result.current.query.isSuccess).toBe(true));
  expect(first.result.current.unseen).toEqual([]);
  await first.unmount();

  // Opened again from the device's copy alone, while the new read is still on its way
  queryClient.clear();
  at('2026-12-14T08:03:00Z');
  let land = () => undefined as void;
  read.mockImplementation(() => new Promise((resolve) => (land = () => resolve(emptyInsights(START, END)))));
  const again = await renderHook(useRange, { wrapper });
  expect(again.result.current.query.data).toBeDefined();
  expect(again.result.current.query.isFetching).toBe(true);
  expect(again.result.current.unseen).toEqual([]);
  await act(async () => land());
  await waitFor(() => expect(again.result.current.query.isFetching).toBe(false));
});
