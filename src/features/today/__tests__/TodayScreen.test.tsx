import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { http } from '@/api/client';
import { ApiError } from '@/api/errors';
import { prayerTimesApi } from '@/api/prayer-times';
import { trackingPrayersApi } from '@/api/tracking-prayers';
import { trackingSummaryApi, trackingSummaryKeys } from '@/api/tracking-summary';
import { queryClient } from '@/api/query-client';
import { timesCache } from '@/features/prayer-times/device-cache';
import { fetchPrayerStatuses } from '@/features/shared/prayer-statuses';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { dayRows } from '@/features/rhythm/dayDetail';
import { LOGS_WAIT_MS, logsState } from '../DayPrayers';
import { SalahDay } from '../SalahDay';
import { TodayScreen } from '../TodayScreen';
import { currentToast, dayLog, PLACES, renderScreen, resetScreenState, signIn, STATUSES, summaryOf, TIMES, CONFIG } from '../test-utils';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';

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
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn(), success: jest.fn() } }));

/** Monday 14 December, 14:00 in the afternoon (TD-Today). Only Date is faked. */
function at(date: Date) {
  jest.useFakeTimers({ now: date, advanceTimers: true, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
}

function mockApi({ summary = summaryOf('2026-12-14'), times = TIMES as unknown } = {}) {
  jest.spyOn(trackingSummaryApi, 'day').mockResolvedValue(summary);
  // Something logged yesterday: not a return
  jest.spyOn(trackingSummaryApi, 'days').mockResolvedValue({ startDate: '2026-12-12', endDate: '2026-12-13', days: [{ date: '2026-12-13', total: 3, counts: { dailyPrayers: 3 } }] });
  jest.spyOn(trackingPrayersApi, 'statuses').mockResolvedValue(STATUSES);
  jest.spyOn(trackingPrayersApi, 'locations').mockResolvedValue(PLACES);
  jest.spyOn(prayerTimesApi, 'config').mockResolvedValue(CONFIG);
  const today = jest.spyOn(prayerTimesApi, 'today');
  if (times instanceof Error) today.mockRejectedValue(times);
  else today.mockResolvedValue(times as typeof TIMES);
}

/**
 * Sends the queue to a fake server, as the app does once signed in: `answer`
 * gets each write and returns the server's `data`, or throws an ApiError.
 * Returns the writes sent, as "METHOD path".
 */
function serve(answer: (method: string, path: string, body: unknown) => unknown) {
  const sent: string[] = [];
  jest.spyOn(http, 'request').mockImplementation(async (config) => {
    sent.push(`${String(config.method).toUpperCase()} ${config.url}`);
    return { data: { success: true, data: answer(String(config.method).toUpperCase(), String(config.url), config.data) } } as never;
  });
  // Writes are stamped with, and sent for, the account signed in
  const status = useAuthStore.getState().status;
  useAuthStore.setState({ status: 'signedIn' } as never);
  cleanups.push(() => useAuthStore.setState({ status } as never));
  outbox.attach('u1');
  return sent;
}

const cleanups: (() => void)[] = [];

const fail500 = () => Promise.reject(new ApiError(500, 'INTERNAL_ERROR', 'x'));

/** The variables of the last write made (sent at once while online). */
const lastWrite = (spy: jest.SpyInstance) => spy.mock.calls.at(-1)?.[1] as Record<string, unknown>;

/** A load that stays under way until `end()` (then fails as a 5xx). */
function hanging() {
  let end = () => undefined as void;
  const promise = new Promise<never>((_, reject) => (end = () => reject(new ApiError(500, 'INTERNAL_ERROR', 'x'))));
  return { load: () => promise, end: () => end() };
}

beforeEach(() => {
  at(new Date(2026, 11, 14, 14, 0));
  signIn();
  markReachable();
});
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  resetScreenState();
  timesCache.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
  mockPush.mockReset();
});

describe('logsState', () => {
  it('a first load is loading; a load again after a failure, with nothing to show, is unknown (the circles stay)', () => {
    expect(logsState({ data: undefined, fetchStatus: 'fetching', errorUpdateCount: 0 })).toBe('loading');
    expect(logsState({ data: undefined, fetchStatus: 'fetching', errorUpdateCount: 1 })).toBe('unknown');
    expect(logsState({ data: undefined, fetchStatus: 'idle', errorUpdateCount: 1 })).toBe('unknown');
    expect(logsState({ data: undefined, fetchStatus: 'paused', errorUpdateCount: 0 })).toBe('unknown');
    expect(logsState({ data: { items: [] }, fetchStatus: 'fetching', errorUpdateCount: 1 })).toBe('known');
  });
});

describe('TD-Today', () => {
  it('greets, shows the day, the arc and the five prayers with their statuses', async () => {
    mockApi({
      summary: summaryOf('2026-12-14', {
        dailyPrayers: [dayLog('FAJR', 's-on')],
        quran: [{ id: 'q', surahName: 'Al-Kahf', surahNumber: 18, versesCount: 10 }],
        intentions: [{ id: 'h', intentionId: 'i', intention: { id: 'i', name: 'Be gentle at home' } }],
      }),
    });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Good afternoon, Aisha')).toBeTruthy();
    expect(screen.getByText(/^Monday 14 December · \d+ Rajab$/)).toBeTruthy();
    expect(await screen.findByText('Asr at 15:42')).toBeTruthy();
    expect(screen.getByText('Salah today')).toBeTruthy();
    expect(screen.getByText('Tap a circle to log')).toBeTruthy();
    expect(screen.getByText('Prayed')).toBeTruthy();
    expect(screen.getByText('Log when ready')).toBeTruthy();
    expect(screen.getAllByText('Upcoming')).toHaveLength(3);
    expect(screen.getByText('Al-Kahf · 10 verses read')).toBeTruthy();
    expect(screen.getByText('Holding this week')).toBeTruthy();
    expect(screen.getByText('Be gentle at home')).toBeTruthy();
  });

  it('TD-Logged: one tap logs Dhuhr as prayed with Undo; Undo clears it', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
    const circle = await screen.findByRole('button', { name: /^Dhuhr: / });
    await act(async () => fireEvent.press(circle));
    expect(currentToast()).toMatchObject({ message: 'Dhuhr logged as prayed', action: 'Undo' });
    expect(outbox.entries.at(-1)).toMatchObject({
      method: 'POST',
      path: '/tracking/prayers/daily',
      body: { prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14' },
    });
    // The day was known: a 409 would update the log already there (not a blind tap)
    expect((outbox.entries.at(-1)!.vars as { blind?: boolean }).blind).toBeUndefined();
    expect(await screen.findAllByText('Prayed')).toHaveLength(1);
    await act(async () => currentToast()!.onAction!());
    // The create was never sent, so the two cancel out
    expect(outbox.pendingCount).toBe(0);
    await waitFor(() => expect(screen.queryByText('Prayed')).toBeNull());
    expect(screen.getAllByText('Log when ready')).toHaveLength(2);
  });

  it('TD-Offline: the toast says it is saved on this device', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
    markUnreachable();
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: /^Dhuhr: / })));
    expect(currentToast()?.message).toBe('Dhuhr logged · saved on this device, will sync');
  });

  it('TD-Prayer-detail: the row opens the details sheet; Not prayed hides place and presence', async () => {
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38, / })));
    expect(await screen.findByText('Today at 5:38 · everything here is optional')).toBeTruthy();
    expect(screen.getByText('Where')).toBeTruthy();
    expect(await screen.findByText('Masjid')).toBeTruthy();
    expect(screen.getByText('Clear this log')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Not prayed')));
    expect(screen.queryByText('Where')).toBeNull();
    expect(screen.getByText('When you make it up, change this to Made up. There’s no time limit.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Done')));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/tracking/prayers/daily/log-FAJR', body: { prayerStatusId: 's-missed' } });
  });

  it('TD-Add-place: a new place joins the list, is chosen, and Done sends it with the log', async () => {
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38, / })));
    await screen.findByText('Masjid');
    await act(async () => fireEvent.press(screen.getByText('Add a place')));
    expect(await screen.findByText('It joins Home, Masjid and Work in your list of places to pray.')).toBeTruthy();
    expect(screen.getByText('2 to 100 characters')).toBeTruthy();
    await act(async () => fireEvent.changeText(screen.getByLabelText('Name'), 'University prayer room'));
    await act(async () => fireEvent.press(screen.getByText('Add place')));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', path: '/customization/prayer-locations', body: { name: 'University prayer room' } });
    // Back on the details, with the new place chosen
    expect(await screen.findByText('Today at 5:38 · everything here is optional')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('togglebutton', { name: 'University prayer room' }).props.accessibilityState).toMatchObject({ checked: true }));
    await act(async () => fireEvent.press(screen.getByText('Done')));
    const placeId = outbox.entries.find((e) => e.path === '/customization/prayer-locations')!.clientId;
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/tracking/prayers/daily/log-FAJR', body: { prayerLocationId: placeId } });
    expect(currentToast()?.message).toBe('Fajr saved');
  });

  it('TD-Prayer-detail: Done stays enabled with a note too long, and sends nothing (GR-Study-note-error)', async () => {
    const nativeFocus = jest.requireActual('react-native/jest/MockNativeMethods').default.focus as jest.Mock;
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38, / })));
    await act(async () => fireEvent.changeText(await screen.findByLabelText('Note'), 'x'.repeat(513)));
    expect(screen.getByText('Notes can be up to 500 characters. This one is 513.')).toBeTruthy();
    const queued = outbox.entries.length;
    expect(screen.getByRole('button', { name: 'Done' })).not.toBeDisabled();
    nativeFocus.mockClear();
    await act(async () => fireEvent.press(screen.getByText('Done')));
    expect(outbox.entries.length).toBe(queued);
    expect(nativeFocus).toHaveBeenCalled();
    // Still open on the details, to cut the note down
    expect(screen.getByText('Today at 5:38 · everything here is optional')).toBeTruthy();
  });

  describe('offline at the Masjid: the unsent row keeps isDefault, so Rhythm’s day sheet says "at the masjid"', () => {
    const masjidLine = () => {
      const summary = queryClient.getQueryData<ReturnType<typeof summaryOf>>(trackingSummaryKeys.day('2026-12-14'));
      const entry = { date: '2026-12-14', areas: ['prayer' as const], prayers: 1, quranVerses: 0, tasksDone: 0 };
      return dayRows(entry, summary, () => false).find((r) => r.area === 'prayer')?.subtitle;
    };

    it('choosing the Masjid in the details sheet', async () => {
      mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
      await renderScreen(<TodayScreen />);
      await screen.findByText('Asr at 15:42');
      markUnreachable();
      await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38, / })));
      await act(async () => fireEvent.press(await screen.findByRole('togglebutton', { name: 'Masjid' })));
      await act(async () => fireEvent.press(screen.getByText('Done')));
      expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', body: { prayerLocationId: 'p-masjid' } });
      const row = queryClient.getQueryData<ReturnType<typeof summaryOf>>(trackingSummaryKeys.day('2026-12-14'))!.dailyPrayers[0]!;
      expect(row.prayerLocation).toEqual({ id: 'p-masjid', name: 'Masjid', isDefault: true });
      expect(masjidLine()).toBe('Fajr · 1 at the masjid');
    });

    it('Undo after clearing a log made at the Masjid', async () => {
      const atMasjid = { prayerLocationId: 'p-masjid', prayerLocation: { id: 'p-masjid', name: 'Masjid', isDefault: true } };
      mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on', atMasjid)] }) });
      await renderScreen(<TodayScreen />);
      await screen.findByText('Asr at 15:42');
      markUnreachable();
      await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38, / })));
      await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
      expect(masjidLine()).toBeUndefined();
      await act(async () => currentToast()!.onAction!());
      expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', body: { prayerLocationId: 'p-masjid' } });
      expect(masjidLine()).toBe('Fajr · 1 at the masjid');
    });
  });

  it('Clear this log: DELETE, back to Log when ready, with Undo', async () => {
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38, / })));
    await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/daily/log-FAJR' });
    expect(currentToast()).toMatchObject({ message: 'Fajr cleared', action: 'Undo' });
    await waitFor(() => expect(screen.getAllByText('Log when ready')).toHaveLength(2));
  });

  it('TD-First-day: Also today explains itself and intentions offer one chip', async () => {
    signIn({ createdAt: '2026-12-14T08:00:00.000Z' });
    mockApi();
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Quran, dhikr, a fast, a kindness, a walk. Whatever you’d like to keep track of, it starts here.')).toBeTruthy();
    expect(screen.getByText('Your intentions')).toBeTruthy();
    expect(screen.getByText('Set an intention')).toBeTruthy();
  });

  it('TD-Return: after two quiet days, Welcome back offers the open prayer and no count of days', async () => {
    mockApi();
    jest.spyOn(trackingSummaryApi, 'days').mockResolvedValue({
      startDate: '2026-12-12',
      endDate: '2026-12-13',
      days: [],
    });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Welcome back')).toBeTruthy();
    expect(screen.getByText('There is nothing to catch up on. Begin wherever you are.')).toBeTruthy();
    expect(screen.getByText('Log Dhuhr')).toBeTruthy();
    expect(screen.queryByText('Also today')).toBeNull();
  });

  it('TD-Friday: the Jumu’ah banner and Jumu’ah in place of Dhuhr', async () => {
    at(new Date(2026, 11, 18, 11, 0));
    mockApi({ summary: summaryOf('2026-12-18'), times: { ...TIMES, date: '2026-12-18', jumuah: '12:33' } });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('It’s Jumu’ah')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Jumu’ah: / })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Dhuhr/ })).toBeNull();
  });

  it('prayer times not set up: a Notice that leads to Prayer times', async () => {
    mockApi({ times: new ApiError(404, 'NOT_FOUND', 'Not configured') });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Your prayer times aren’t set up yet')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Set up prayer times')));
    expect(mockPush).toHaveBeenCalledWith('/prayer-times');
    // The prayers can still be logged, without times
    expect(screen.getAllByText('Log when ready')).toHaveLength(5);
  });

  it('a day that can’t load (5xx) keeps a calm Notice with Try again, and the prayers still log', async () => {
    mockApi();
    const day = jest.spyOn(trackingSummaryApi, 'day').mockImplementation(fail500);
    const sent = serve((method, path) =>
      method === 'POST' ? { id: 'srv-z', prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14T00:00:00.000Z' } : { id: path.split('/').pop(), prayerName: 'ZUHR', prayerStatusId: 's-late', date: '2026-12-14T00:00:00.000Z' }
    );
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Couldn’t load today', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText('Your entries are safe. This is only about showing them here.')).toBeTruthy();
    // flows/00: never the danger Notice, which is announced as an alert
    expect(screen.queryByRole('alert')).toBeNull();
    // B2: logging never waits for the day's logs; the tap is blind (it never overwrites a log already there)
    expect(screen.getByText('Tap a circle to log')).toBeTruthy();
    // The day's refresh once the tap is sent stays under way, to look at the screen meanwhile
    const refetch = hanging();
    day.mockImplementation(refetch.load);
    const calls = day.mock.calls.length;
    const enqueue = jest.spyOn(outbox, 'enqueue');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr: / })));
    expect(lastWrite(enqueue)).toMatchObject({ prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14', blind: true });
    expect(await screen.findByRole('button', { name: /^Dhuhr: Prayed/ })).toBeTruthy();

    // B3 (rereview2-m12): sent, it still shows, and the day's refresh keeps the circles (no Skeletons)
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent).toEqual(['POST /tracking/prayers/daily']);
    await waitFor(() => expect(day.mock.calls.length).toBeGreaterThan(calls));
    expect(screen.queryByTestId('day-prayers-loading')).toBeNull();
    expect(screen.getByRole('button', { name: /^Dhuhr: Prayed/ })).toBeTruthy();
    expect(screen.getByText('Couldn’t load today')).toBeTruthy();
    day.mockImplementation(fail500);
    await act(async () => refetch.end());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1_500)); // the query's one quiet retry
    });
    expect(screen.getByRole('button', { name: /^Dhuhr: Prayed/ })).toBeTruthy();
    expect(screen.getByText('Couldn’t load today')).toBeTruthy();

    // A correction goes to the log the tap made, by its server id: never a second blind create
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr: / })));
    expect(lastWrite(enqueue)).toMatchObject({ id: 'srv-z', body: { prayerStatusId: 's-late' } });
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent).toEqual(['POST /tracking/prayers/daily', 'PUT /tracking/prayers/daily/srv-z']);
    expect(await screen.findByRole('button', { name: /^Dhuhr: Prayed later/ })).toBeTruthy();
  }, 20_000);

  it('a day that can’t load: a blind tap on a prayer logged elsewhere shows the log already there once sent', async () => {
    timesCache.set(TIMES);
    mockApi();
    jest.spyOn(trackingSummaryApi, 'day').mockImplementation(fail500);
    // Logged on another device as Made up
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue({ items: [dayLog('ZUHR', 's-qada', { id: 'srv-there' })], total: 1, page: 1, totalPages: 1, limit: 100 });
    const sent = serve((method) => {
      if (method === 'POST') throw new ApiError(409, 'PRAYER_ALREADY_LOGGED', 'Already logged');
      throw new Error('unexpected');
    });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Couldn’t load today', {}, { timeout: 4000 })).toBeTruthy();
    await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr: / })));
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent).toEqual(['POST /tracking/prayers/daily']);
    expect(await screen.findByRole('button', { name: /^Dhuhr: Made up/ })).toBeTruthy();
    // A change now goes to that log, as seen
    const enqueue = jest.spyOn(outbox, 'enqueue');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr: / })));
    expect(lastWrite(enqueue)).toMatchObject({ id: 'srv-there' });
  }, 20_000);

  it('a day that can’t load, with no times: trying again never swaps the screen for Preparing today, and an open sheet stays', async () => {
    mockApi({ times: new ApiError(404, 'NOT_FOUND', 'Not configured') });
    const day = jest.spyOn(trackingSummaryApi, 'day').mockImplementation(fail500);
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Couldn’t load today', {}, { timeout: 4000 })).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr, / })));
    expect(await screen.findByText('Done')).toBeTruthy();
    const refetch = hanging();
    day.mockImplementation(refetch.load);
    await act(async () => {
      void queryClient.refetchQueries({ queryKey: trackingSummaryKeys.all });
      await new Promise((r) => setTimeout(r, 600));
    });
    expect(screen.queryByText('Preparing today')).toBeNull();
    expect(screen.getByText('Salah today')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    await act(async () => refetch.end());
  }, 20_000);

  it('TD-Loading: Preparing today, only after 400 ms; then the day enters', async () => {
    mockApi();
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    jest.spyOn(trackingSummaryApi, 'day').mockImplementation(() => gate.then(() => summaryOf('2026-12-14')));
    jest.spyOn(prayerTimesApi, 'today').mockImplementation(() => gate.then(() => TIMES));
    await renderScreen(<TodayScreen />);
    expect(screen.queryByText('Preparing today')).toBeNull();
    expect(await screen.findByText('Preparing today')).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByText('Asr at 15:42')).toBeTruthy();
    expect(screen.queryByText('Preparing today')).toBeNull();
  });

  it('offline on a cold start with no times on the device: never stuck on Preparing today', async () => {
    mockApi();
    markUnreachable();
    await renderScreen(<TodayScreen />);
    // Queries pause offline: the day can't load, so it says so instead of loading forever
    expect(await screen.findByText('Couldn’t load today')).toBeTruthy();
    // The shared LoadError's offline words: logging still saves on the device
    expect(screen.getAllByText(LOAD_ERROR_COPY.offline).length).toBeGreaterThan(0);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 600));
    });
    expect(screen.queryByText('Preparing today')).toBeNull();
    expect(screen.getByText('Salah today')).toBeTruthy();
    expect(trackingSummaryApi.day).not.toHaveBeenCalled();
  });

  it('offline on a cold start with times saved: the circles show and log (blind), clearing takes it back; once online, the day', async () => {
    timesCache.set(TIMES);
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await fetchPrayerStatuses(); // saved on the device on an earlier day
    markUnreachable();
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Asr at 15:42')).toBeTruthy();
    expect(screen.getByText('Couldn’t load today')).toBeTruthy();
    expect(screen.getByText('Tap a circle to log')).toBeTruthy();
    expect(screen.queryByText('The prayers you’ve logged will show here once they load. You can log again then.')).toBeNull();

    // flows/00: "Offline: logging still works"
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr: / })));
    // TD-Offline: the check, the prayer alone, no Undo (the log is there to clear)
    expect(currentToast()).toMatchObject({ message: 'Dhuhr logged · saved on this device, will sync', icon: 'check' });
    expect(currentToast()!.action).toBeUndefined();
    const entry = outbox.entries.at(-1)!;
    expect(entry).toMatchObject({ method: 'POST', path: '/tracking/prayers/daily', body: { prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14' } });
    // Made without seeing the day: marked, and the mark is never sent
    expect(entry.vars).toMatchObject({ blind: true });
    expect(entry.body).not.toHaveProperty('blind');
    // The circle shows the tap, though the day's logs never loaded
    expect(await screen.findByRole('button', { name: /^Dhuhr: Prayed/ })).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr, / })));
    await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
    expect(outbox.pendingCount).toBe(0);
    expect(await screen.findByRole('button', { name: /^Dhuhr: Log when ready/ })).toBeTruthy();

    // Back online: the day loads, and Fajr shows as logged earlier
    await act(async () => markReachable());
    expect(await screen.findByRole('button', { name: /^Fajr: Prayed/ })).toBeTruthy();
    expect(screen.queryByText('Couldn’t load today')).toBeNull();
  });

  it('while the day’s logs load (times known): Skeletons, no circles to tap; then the logged prayer', async () => {
    timesCache.set(TIMES);
    mockApi();
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    jest
      .spyOn(trackingSummaryApi, 'day')
      .mockImplementation(() => gate.then(() => summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] })));
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Asr at 15:42')).toBeTruthy();
    expect(screen.getByTestId('day-prayers-loading')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Fajr/ })).toBeNull();
    expect(await screen.findByLabelText('Loading the prayers')).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByRole('button', { name: /^Fajr: Prayed/ })).toBeTruthy();
    expect(screen.queryByTestId('day-prayers-loading')).toBeNull();
  });

  it('a day’s logs that take too long to load: the Skeletons give way to the circles, which log (blind)', async () => {
    timesCache.set(TIMES);
    mockApi();
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    jest
      .spyOn(trackingSummaryApi, 'day')
      .mockImplementation(() => gate.then(() => summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] })));
    await renderScreen(<TodayScreen />);
    expect(await screen.findByLabelText('Loading the prayers')).toBeTruthy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, LOGS_WAIT_MS));
    });
    expect(screen.queryByTestId('day-prayers-loading')).toBeNull();
    expect(screen.getByText('Tap a circle to log')).toBeTruthy();
    // Still loading: no "Couldn't load" yet
    expect(screen.queryByText('Couldn’t load today')).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr: / })));
    expect(outbox.entries.at(-1)!.vars).toMatchObject({ prayerName: 'ZUHR', blind: true });
    await act(async () => release());
    expect(await screen.findByRole('button', { name: /^Fajr: Prayed/ })).toBeTruthy();
    // The tap, still unsent, is laid over the day that loaded
    expect(screen.getByRole('button', { name: /^Dhuhr: Prayed/ })).toBeTruthy();
  });

  it('TD-More: Log something else, and a row goes to its section', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'More' })));
    expect(await screen.findByText('Log something else')).toBeTruthy();
    expect(screen.getByText('Witr, Duha, Tahajjud and more')).toBeTruthy();
    expect(screen.getByText('Hold an intention')).toBeTruthy();
  });

  it('the tiles open their Worship section; Fast and Charity also open the log sheet', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 15:42');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Fast' })));
    expect(mockPush).toHaveBeenLastCalledWith('/worship?section=fasting&log=1');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Charity' })));
    expect(mockPush).toHaveBeenLastCalledWith('/worship?section=giving&log=1');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Quran' })));
    expect(mockPush).toHaveBeenLastCalledWith('/worship?section=quran');
  });
});

describe('SalahDay (Worship › Salah, any day)', () => {
  const page = (items: ReturnType<typeof dayLog>[]) => ({ items, total: items.length, page: 1, totalPages: 1, limit: 100 });

  it('a day whose logs can’t load (5xx): a tap stays shown once sent', async () => {
    mockApi();
    jest.spyOn(trackingPrayersApi, 'daily').mockImplementation(fail500);
    const sent = serve(() => ({ id: 'srv-i', prayerName: 'ISHA', prayerStatusId: 's-on', date: '2026-12-12T00:00:00.000Z' }));
    await fetchPrayerStatuses();
    await renderScreen(<SalahDay day="2026-12-12" />);
    await waitFor(() => expect(trackingPrayersApi.daily).toHaveBeenCalledTimes(2), { timeout: 4000 });
    // The circles show once the second failure has settled into the error state, which can lag on a busy runner
    const isha = await screen.findByRole('button', { name: /^Isha: / }, { timeout: 4000 });
    const enqueue = jest.spyOn(outbox, 'enqueue');
    await act(async () => fireEvent.press(isha));
    expect(lastWrite(enqueue)).toMatchObject({ prayerName: 'ISHA', blind: true });
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent).toEqual(['POST /tracking/prayers/daily']);
    await waitFor(() => expect(trackingPrayersApi.daily).toHaveBeenCalledTimes(3));
    expect(screen.queryByTestId('day-prayers-loading')).toBeNull();
    expect(screen.getByRole('button', { name: /^Isha: Prayed/ })).toBeTruthy();
  }, 20_000);

  it('offline with the day’s logs unknown: the circles show and log (blind); once loaded, the logged prayer', async () => {
    mockApi();
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([dayLog('FAJR', 's-on', { date: '2026-12-12T00:00:00.000Z' })]));
    await fetchPrayerStatuses();
    markUnreachable();
    await renderScreen(<SalahDay day="2026-12-12" />);
    expect(await screen.findByText('Tap a circle to change')).toBeTruthy();
    expect(screen.queryByText('The prayers you’ve logged will show here once they load. You can log again then.')).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Isha: / })));
    expect(outbox.entries.at(-1)).toMatchObject({ body: { prayerName: 'ISHA', prayerStatusId: 's-on', date: '2026-12-12' } });
    expect(outbox.entries.at(-1)!.vars).toMatchObject({ blind: true });
    expect(await screen.findByRole('button', { name: /^Isha: Prayed/ })).toBeTruthy();
    expect(currentToast()!.action).toBeUndefined();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Isha, / })));
    await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
    expect(outbox.pendingCount).toBe(0);
    await act(async () => markReachable());
    expect(await screen.findByRole('button', { name: /^Fajr: Prayed/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Isha: (?!Prayed)/ })).toBeTruthy();
  });
});
