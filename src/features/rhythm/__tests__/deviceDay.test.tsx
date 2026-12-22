import 'react-native-gesture-handler/jestSetup';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { queryClient } from '@/api/query-client';
import { renderHook, screen, waitFor } from '@testing-library/react-native';
import { rhythmApi, type RangeInsights } from '@/api/rhythm';
import { renderScreen, resetScreenState, signIn } from '@/features/today/test-utils';
import RhythmReport from '@/app/(app)/rhythm/[report]';
import { __resetRhythmCopiesForTests, useFirstDay, useRhythmToday } from '../queries';
import { RhythmScreen } from '../ui/RhythmScreen';
import { decemberInsights } from '../__testutils__/insights';

/**
 * Rhythm decides "today" by the phone's own calendar, as every log is dated
 * (review-m6 F-B1), never by the profile's time zone, which follows the
 * prayer location and can be another city's. The tests run with the device
 * on UTC and a profile zone on the other side of midnight.
 */

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
    useLocalSearchParams: () => mockParams.current,
    Redirect: ({ href }: { href: string }) => <Text>{`Redirect to ${href}`}</Text>,
  };
});

/** Only the clock is fixed; timers stay real so the screens' requests and waits run as usual. */
function setClock(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
      'queueMicrotask',
      'hrtime',
      'performance',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
    ],
  });
}

const Providers = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;

function serve() {
  jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null });
  return jest.spyOn(rhythmApi, 'insights').mockImplementation(async (s, e): Promise<RangeInsights> => ({ ...decemberInsights(), startDate: s, endDate: e }));
}

// The device runs on UTC in tests: these say so, so a change there shows here first
const deviceIsUtc = () => expect(new Date('2026-12-20T01:00:00Z').getDate()).toBe(20);

beforeEach(() => __resetRhythmCopiesForTests());
afterEach(() => {
  resetScreenState();
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('today and the first day', () => {
  // Nothing logged yet: the account's own first day
  beforeEach(() => void jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null }));

  it('a profile behind the phone: today is the phone’s day, not the profile’s', async () => {
    deviceIsUtc();
    setClock('2026-12-20T01:00:00Z'); // 20 December on the phone, 19 December in New York
    signIn({ timezone: 'America/New_York', createdAt: '2026-12-01T03:00:00.000Z' });
    expect((await renderHook(() => useRhythmToday())).result.current).toBe('2026-12-20');
    // In New York the account began on 30 November; on the phone it began on 1 December
    expect((await renderHook(() => useFirstDay(), { wrapper: Providers })).result.current).toBe('2026-12-01');
  });

  it('a profile ahead of the phone: today is the phone’s day, not the profile’s', async () => {
    setClock('2026-12-19T22:00:00Z'); // 19 December on the phone, 20 December in Dubai
    signIn({ timezone: 'Asia/Dubai', createdAt: '2026-12-01T22:00:00.000Z' });
    expect((await renderHook(() => useRhythmToday())).result.current).toBe('2026-12-19');
    expect((await renderHook(() => useFirstDay(), { wrapper: Providers })).result.current).toBe('2026-12-01');
  });
});

describe('the Rhythm screen', () => {
  it('a profile behind the phone still reads and counts the phone’s today', async () => {
    setClock('2026-12-20T01:00:00Z');
    signIn({ timezone: 'America/New_York', createdAt: '2025-01-01T09:00:00.000Z' });
    const call = serve();
    await renderScreen(<RhythmScreen />);
    await waitFor(() => expect(call).toHaveBeenCalledWith('2026-12-01', '2026-12-20', expect.any(String)));
    // The 20th has passed (it's today), so it opens; it isn't drawn as ahead
    expect(await screen.findByRole('button', { name: /^Sunday 20 December: / })).toBeTruthy();
    expect(screen.queryByLabelText('Sunday 20 December: ahead')).toBeNull();
    expect(screen.getByRole('button', { name: 'Later' })).toBeDisabled();
  });

  it('a profile ahead of the phone doesn’t move today on a day', async () => {
    setClock('2026-12-19T22:00:00Z');
    signIn({ timezone: 'Asia/Dubai', createdAt: '2025-01-01T09:00:00.000Z' });
    const call = serve();
    await renderScreen(<RhythmScreen />);
    await waitFor(() => expect(call).toHaveBeenCalledWith('2026-12-01', '2026-12-19', expect.any(String)));
    expect(await screen.findByRole('button', { name: /^Saturday 19 December: / })).toBeTruthy();
    // The 20th is still ahead on the phone, so it isn't a button
    expect(screen.getByLabelText('Sunday 20 December: ahead')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Sunday 20 December/ })).toBeNull();
  });
});

describe('the report route', () => {
  it('takes the phone’s today as the last day, though the profile is still on the day before', async () => {
    setClock('2026-12-20T01:00:00Z');
    signIn({ timezone: 'America/New_York', createdAt: '2025-01-01T09:00:00.000Z' });
    const call = serve();
    mockParams.current = { report: 'quran', period: 'month', from: '2026-12-01', to: '2026-12-20' };
    await renderScreen(<RhythmReport />);
    await waitFor(() => expect(call).toHaveBeenCalledWith('2026-12-01', '2026-12-20', expect.any(String)));
    expect(call).not.toHaveBeenCalledWith('2026-12-01', '2026-12-19', expect.any(String));
  });

  it('refuses a day after the phone’s today, though the profile has reached it', async () => {
    setClock('2026-12-19T22:00:00Z');
    signIn({ timezone: 'Asia/Dubai', createdAt: '2025-01-01T09:00:00.000Z' });
    const call = serve();
    mockParams.current = { report: 'quran', period: 'month', from: '2026-12-01', to: '2026-12-20' };
    await renderScreen(<RhythmReport />);
    // Falls back to this month so far, on the phone
    await waitFor(() => expect(call).toHaveBeenCalledWith('2026-12-01', '2026-12-19', expect.any(String)));
  });
});
