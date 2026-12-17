import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { trackingPrayerKeys, trackingPrayersApi } from '@/api/tracking-prayers';
import { fetchPrayerStatuses, savedStatuses, usePrayerStatuses } from '../prayer-statuses';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  const store = actual.memoryStorage();
  return { ...actual, createKeyValueStorage: () => store };
});

const ROWS = [
  { id: 's-on', name: 'PRAYED_ON_TIME' as const, label: 'Prayed on time', sortOrder: 1 },
  { id: 's-missed', name: 'MISSED' as const, label: 'Missed', sortOrder: 4 },
];

afterEach(() => jest.restoreAllMocks());

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

it('uses the one key Today and Worship share', () => {
  expect(trackingPrayerKeys.statuses).toEqual(['reference', 'prayer-statuses']);
});

it('keeps the ids on the device, and starts from them on the next open', async () => {
  jest.spyOn(trackingPrayersApi, 'statuses').mockResolvedValue(ROWS);
  await fetchPrayerStatuses();
  expect(savedStatuses()).toEqual([
    { id: 's-on', name: 'PRAYED_ON_TIME' },
    { id: 's-missed', name: 'MISSED' },
  ]);

  // Offline cold start: the server never answers, the device copy is enough to log
  jest.spyOn(trackingPrayersApi, 'statuses').mockReturnValue(new Promise(() => undefined));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = await renderHook(() => usePrayerStatuses(), { wrapper: wrapper(client) });
  await waitFor(() => expect(result.current.ready).toBe(true));
  expect(result.current.idOf).toEqual({ PRAYED_ON_TIME: 's-on', MISSED: 's-missed' });
  expect(result.current.nameOf).toEqual({ 's-on': 'PRAYED_ON_TIME', 's-missed': 'MISSED' });
  expect(result.current.list.map((s) => s.id)).toEqual(['s-on', 's-missed']);
  client.clear();
});
