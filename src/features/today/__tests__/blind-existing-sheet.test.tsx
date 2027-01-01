import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { __serverAnswersForTests, http } from '@/api/client';
import { ApiError } from '@/api/errors';
import { intentionsApi } from '@/api/intentions';
import { prayerTimesApi } from '@/api/prayer-times';
import { trackingPrayersApi } from '@/api/tracking-prayers';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { timesCache } from '@/features/prayer-times/device-cache';
import { fetchPrayerStatuses } from '@/features/shared/prayer-statuses';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { TodayScreen } from '../TodayScreen';
import { keptMessage } from '../mutations';
import { CONFIG, currentToast, dayLog, mockRoutine, PLACES, renderScreen, resetScreenState, signIn, STATUSES, summaryOf, TIMES } from '../test-utils';

__serverAnswersForTests();

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), canGoBack: () => false, replace: jest.fn() },
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(cb, [cb]);
  },
}));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
// The Loader's endless trace never settles under Jest: a still stand-in with the same words
jest.mock('@/components/ui/Loader', () => {
  const { Text } = jest.requireActual('react-native');
  return { Loader: ({ label }: { label?: string }) => <Text accessibilityRole="progressbar">{label}</Text> };
});
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), land: jest.fn(), pass: jest.fn(), mark: jest.fn(), selection: jest.fn(), success: jest.fn() } }));

/**
 * A blind tap (made while the day's logs weren't known) that turns out to be
 * logged already keeps the log on the server (`existing`, `dropEdits`). These
 * cover what the details sheet and the toasts do around that (rereview3-m12
 * notes 1 and 3).
 */

/** Monday 14 December, 14:00 in the afternoon (TD-Today). Only Date is faked. */
function at(date: Date) {
  jest.useFakeTimers({ now: date, advanceTimers: true, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
}

function mockApi({ summary = summaryOf('2026-12-14'), times = TIMES as unknown } = {}) {
  mockRoutine();
  jest.spyOn(trackingSummaryApi, 'day').mockResolvedValue(summary);
  // Something logged yesterday: not a return
  jest.spyOn(trackingSummaryApi, 'days').mockResolvedValue({ startDate: '2026-12-12', endDate: '2026-12-13', days: [{ date: '2026-12-13', total: 3, counts: { dailyPrayers: 3 } }] });
  // No tasks or intentions here: these tests are about the prayers
  jest.spyOn(intentionsApi, 'tasks').mockResolvedValue(theDay([]) as never);
  jest.spyOn(intentionsApi, 'holds').mockResolvedValue(theDay([]) as never);
  jest.spyOn(intentionsApi, 'intentions').mockResolvedValue([]);
  jest.spyOn(intentionsApi, 'taskStatuses').mockResolvedValue([]);
  jest.spyOn(intentionsApi, 'taskPriorities').mockResolvedValue([]);
  jest.spyOn(trackingPrayersApi, 'statuses').mockResolvedValue(STATUSES);
  jest.spyOn(trackingPrayersApi, 'locations').mockResolvedValue(PLACES);
  jest.spyOn(prayerTimesApi, 'config').mockResolvedValue(CONFIG);
  const today = jest.spyOn(prayerTimesApi, 'today');
  if (times instanceof Error) today.mockRejectedValue(times);
  else today.mockResolvedValue(times as typeof TIMES);
}


const cleanups: (() => void)[] = [];
type Req = { method: string; url: string; body: unknown };
function serveAsync(answer: (r: Req) => Promise<unknown>) {
  const sent: Req[] = [];
  jest.spyOn(http, 'request').mockImplementation(async (config) => {
    const r = { method: String(config.method).toUpperCase(), url: String(config.url), body: config.data };
    // (the first day there is to look back on is read once, for the day pickers)
    if (!String(r.url).endsWith('/first-day')) sent.push(r);
    return { data: { success: true, data: await answer(r) } } as never;
  });
  const status = useAuthStore.getState().status;
  useAuthStore.setState({ status: 'signedIn' } as never);
  cleanups.push(() => useAuthStore.setState({ status } as never));
  outbox.attach('u1');
  return sent;
}
const fail500 = () => Promise.reject(new ApiError(500, 'INTERNAL_ERROR', 'x'));
const label = (re: RegExp) => screen.getByRole('checkbox', { name: re }).props.accessibilityLabel as string;
const theDay = (items: ReturnType<typeof dayLog>[]) => ({ items, total: items.length, page: 1, totalPages: 1, limit: 100 });
const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

beforeEach(() => {
  at(new Date(2026, 11, 14, 14, 0));
  signIn();
  markReachable();
  timesCache.set(TIMES);
  mockApi();
  // The day can't load: taps are blind
  jest.spyOn(trackingSummaryApi, 'day').mockImplementation(fail500);
});
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
  resetScreenState();
  timesCache.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
  mockPush.mockReset();
});

it('a details sheet open while the tap resolves to the log already there sends only what the person changed (note 1)', async () => {
  jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(theDay([dayLog('ZUHR', 's-qada', { id: 'srv-there' })]));
  let release = () => undefined as void;
  const gate = new Promise<void>((res) => (release = () => res()));
  const sent = serveAsync(async (r) => {
    if (r.method === 'POST') {
      await gate;
      throw new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
    }
    return { ...dayLog('ZUHR', 's-qada', { id: 'srv-there' }), notes: 'at the masjid' };
  });
  await renderScreen(<TodayScreen />);
  expect(await screen.findByText('Couldn’t load today', {}, { timeout: 4000 })).toBeTruthy();
  await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
  await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
  await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr, / })));
  expect(await screen.findByText('Done')).toBeTruthy();
  await act(async () => release());
  await waitFor(() => expect(outbox.pendingCount).toBe(0));
  await wait(300);
  // Behind the sheet, the circle reads the other device's log
  expect(label(/^Dhuhr: /)).toMatch(/^Dhuhr: Made up/);
  await act(async () => fireEvent.changeText(screen.getByPlaceholderText('Anything you want to remember'), 'at the masjid'));
  await act(async () => fireEvent.press(screen.getByText('Done')));
  await waitFor(() => expect(outbox.pendingCount).toBe(0));
  const put = sent.find((r) => r.method === 'PUT');
  expect(put).toMatchObject({ url: '/tracking/prayers/daily/srv-there' });
  // The note alone: "Made up" is never overwritten with the sheet's stale "Prayed"
  expect(put!.body).toEqual({ notes: 'at the masjid' });
}, 25_000);

it('says so when a tap with details turns out to be logged already, and its details are dropped (note 3)', async () => {
  jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(theDay([dayLog('FAJR', 's-on', { id: 'srv-fajr' })]));
  // The statuses reached this device on an earlier launch
  await fetchPrayerStatuses();
  const sent = serveAsync(async (r) => {
    if (r.method === 'POST') throw new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
    return null;
  });
  markUnreachable();
  await renderScreen(<TodayScreen />);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: /^Fajr: / })).toBeTruthy(), { timeout: 4000 });
  // Offline: a blind tap, then a note typed onto it in the details sheet
  await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Fajr: / })));
  await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, / })));
  await act(async () => fireEvent.changeText(await screen.findByPlaceholderText('Anything you want to remember'), 'with the family'));
  await act(async () => fireEvent.press(screen.getByText('Done')));
  expect(outbox.entries.map((e) => e.method)).toEqual(['POST', 'PUT']);
  // Back online (the sync engine isn't running here, so the reconnect's retry is made by hand)
  await act(async () => {
    markReachable();
    await outbox.retry({ parked: true });
  });
  await waitFor(() => expect(outbox.pendingCount).toBe(0));
  // The note went nowhere (the log already there is kept as it is), and the person is told
  expect(sent.map((r) => r.method)).toEqual(['POST']);
  expect(currentToast()).toMatchObject({ message: keptMessage('FAJR') });
  expect(currentToast()?.action).toBeUndefined();
}, 25_000);

it('stays quiet when the log already there is the same as the tap', async () => {
  jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(theDay([dayLog('FAJR', 's-on', { id: 'srv-fajr' })]));
  const sent = serveAsync(async (r) => {
    if (r.method === 'POST') throw new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
    return null;
  });
  await renderScreen(<TodayScreen />);
  expect(await screen.findByText('Couldn’t load today', {}, { timeout: 4000 })).toBeTruthy();
  await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
  await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Fajr: / })));
  await waitFor(() => expect(outbox.pendingCount).toBe(0));
  expect(sent.map((r) => r.method)).toEqual(['POST']);
  expect(currentToast()?.message).not.toBe(keptMessage('FAJR'));
}, 25_000);
