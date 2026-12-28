import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { authApi } from '@/api/auth';
import { queryClient } from '@/api/query-client';
import type { Session } from '@/api/types';
import { queryKeys } from '@/api/users';
import { useSessionsNow } from '../sessions';

const mockFocus: { come: () => void } = { come: () => undefined };
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    mockFocus.come = effect;
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]);
  },
}));
const one = (id: string) => ({ id, deviceName: id, current: id === 'phone' }) as Session;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
afterEach(() => queryClient.clear());

it('shows a device that came in a moment ago, though the list was fetched just before', async () => {
  const ask = jest.spyOn(authApi, 'sessions').mockResolvedValue([one('phone')]);
  queryClient.setQueryData(queryKeys.sessions, [one('phone')]);
  ask.mockResolvedValue([one('phone'), one('browser')]);
  const { result } = await renderHook(() => useSessionsNow().data, { wrapper });
  await waitFor(() => expect(result.current).toHaveLength(2));
  expect(ask).toHaveBeenCalledTimes(1);
  // Back on the page later
  ask.mockResolvedValue([one('phone')]);
  await act(async () => mockFocus.come());
  await waitFor(() => expect(result.current).toHaveLength(1));
  expect(ask).toHaveBeenCalledTimes(2);
});

it('asks once when nothing is known yet', async () => {
  const ask = jest.spyOn(authApi, 'sessions').mockReset().mockResolvedValue([one('phone')]);
  const { result } = await renderHook(() => useSessionsNow().data, { wrapper });
  await waitFor(() => expect(result.current).toHaveLength(1));
  expect(ask).toHaveBeenCalledTimes(1);
});
