import { act, renderHook } from '@testing-library/react-native';
import { rhythmApi, rhythmKeys, type RangeInsights } from '@/api/rhythm';
import { queryClient } from '@/api/query-client';
import { localDay } from '@/features/today/date';
import { keep } from '@/ledger/here';
import { outbox } from '@/sync';
import type { OutboxEvent } from '@/sync/types';
import { rhythmInView, rhythmShows, useCountAhead } from '../ahead';
import { __resetRhythmCopiesForTests } from '../queries';
import { resolveRange } from '../ranges';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

const month = () => resolveRange({ period: 'month', offset: 0, custom: null }, localDay());
let insights: jest.SpyInstance;
let tell: (e: OutboxEvent) => void;
let synced: number | null;
const logged = () => act(async () => ((synced = Date.now()), tell({ type: 'drained' } as OutboxEvent)));
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  jest.useFakeTimers();
  synced = null;
  keep.state.setState({ standing: 'open' });
  insights = jest.spyOn(rhythmApi, 'insights').mockImplementation(async () => ({ days: [] }) as unknown as RangeInsights);
  jest.spyOn(outbox, 'lastSyncedAt', 'get').mockImplementation(() => synced);
  jest.spyOn(outbox, 'subscribe').mockImplementation((l) => ((tell = l as typeof tell), () => undefined));
});
afterEach(() => {
  rhythmInView(false);
  rhythmShows({ period: 'month', offset: 0, custom: null });
  keep.state.setState({ standing: 'closed' });
  __resetRhythmCopiesForTests();
  queryClient.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('counts the month once after the start, and again soon after a log', async () => {
  await renderHook(() => useCountAhead());
  await pass(1_500);
  const { start, through } = month();
  expect(insights.mock.calls).toEqual([[start, through, localDay()]]);
  await logged();
  expect(insights).toHaveBeenCalledTimes(1);
  await pass(350);
  expect(insights).toHaveBeenCalledTimes(2);
  expect(queryClient.getQueryState(rhythmKeys.range(start, through))?.dataUpdatedAt).toBeGreaterThanOrEqual(synced!);
});

it('several logs in a row are counted once', async () => {
  await renderHook(() => useCountAhead());
  await pass(1_500);
  for (let i = 0; i < 5; i++) {
    await logged();
    await pass(200);
  }
  await pass(350);
  expect(insights).toHaveBeenCalledTimes(2);
});

it('counts the range Rhythm was left on, and nothing while Rhythm is in view, which reads for itself', async () => {
  await renderHook(() => useCountAhead());
  await pass(1_500);
  rhythmShows({ period: 'week', offset: 0, custom: null });
  await logged();
  await pass(350);
  const week = resolveRange({ period: 'week', offset: 0, custom: null }, localDay());
  expect(insights).toHaveBeenLastCalledWith(week.start, week.through, localDay());
  rhythmInView(true);
  await logged();
  await pass(350);
  expect(insights).toHaveBeenCalledTimes(2);
});

it('asks nothing until the person’s records are open on this device', async () => {
  keep.state.setState({ standing: 'locked' });
  await renderHook(() => useCountAhead());
  await pass(1_500);
  expect(insights).not.toHaveBeenCalled();
});
