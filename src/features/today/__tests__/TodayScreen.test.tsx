import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { __serverAnswersForTests, http } from '@/api/client';
import { ApiError } from '@/api/errors';
import { prayerTimesApi } from '@/api/prayer-times';
import { trackingPrayersApi } from '@/api/tracking-prayers';
import { intentionsApi, taskKeys, type IntentionHold, type Task } from '@/api/intentions';
import { rhythmApi } from '@/api/rhythm';
import type { RoutineItem } from '@/api/routine';
import { worshipApi, type QuranPlace } from '@/api/worship';
import { trackingSummaryApi, trackingSummaryKeys } from '@/api/tracking-summary';
import { queryClient } from '@/api/query-client';
import { timesCache } from '@/features/prayer-times/device-cache';
import { fetchPrayerStatuses } from '@/features/shared/prayer-statuses';
import { keep } from '@/ledger/here';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { prayersLine } from '@/features/rhythm/dayDetail';
import { LOGS_WAIT_MS, logsState } from '../DayPrayers';
import { buildDay, rowWords } from '../prayers';
import { SalahDay } from '../SalahDay';
import { TodayScreen } from '../TodayScreen';
import { currentToast, dayLog, mockRoutine, PLACES, renderScreen, resetScreenState, signIn, STATUSES, summaryOf, TIMES, CONFIG } from '../test-utils';
import { __resetClosedNotesForTests, closeNote } from '@/features/shared/closed-notes';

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

/** Monday 14 December, 14:00 in the afternoon (TD-Today). Only Date is faked. */
function at(date: Date) {
  jest.useFakeTimers({ now: date, advanceTimers: true, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
}

const PAGE = { page: 1, totalPages: 1, limit: 100 };
const TASK_STATUSES = [
  { id: 't-todo', name: 'NOT_STARTED', label: 'Not started', sortOrder: 1 },
  { id: 't-doing', name: 'IN_PROGRESS', label: 'In progress', sortOrder: 2 },
  { id: 't-done', name: 'COMPLETED', label: 'Completed', sortOrder: 3 },
];

function mockApi({ summary = summaryOf('2026-12-14'), times = TIMES as unknown, tasks = [] as Task[], holds = [] as IntentionHold[] } = {}) {
  mockRoutine();
  jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null });
  // The weeks behind the bar, read once Today has settled
  jest.spyOn(rhythmApi, 'insights').mockResolvedValue({ days: [] } as never);
  jest.spyOn(intentionsApi, 'tasks').mockResolvedValue({ items: tasks, total: tasks.length, ...PAGE });
  jest.spyOn(intentionsApi, 'holds').mockResolvedValue({ items: holds, total: holds.length, ...PAGE });
  jest.spyOn(intentionsApi, 'intentions').mockResolvedValue([]);
  jest.spyOn(intentionsApi, 'taskStatuses').mockResolvedValue(TASK_STATUSES);
  jest.spyOn(intentionsApi, 'taskPriorities').mockResolvedValue([]);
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
    // (the first day there is to look back on is read once, for the day pickers)
    if (String(config.url).endsWith('/first-day')) return { data: { success: true, data: { date: null } } } as never;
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

/** One of the three tabs of what there is to do beside worship. */
const openTab = async (name: RegExp) => act(async () => fireEvent.press(await screen.findByRole('radio', { name })));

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
  // What they closed in one test isn't closed in the next
  __resetClosedNotesForTests();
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
  it('greets, shows the day to slide along, what comes next, and the five prayers with their statuses', async () => {
    mockApi({
      summary: summaryOf('2026-12-14', {
        dailyPrayers: [dayLog('FAJR', 's-on')],
        quran: [{ id: 'q', surahName: 'Al-Kahf', surahNumber: 18, versesCount: 10 }],
      }),
      holds: [{ id: 'h', intentionId: 'i', intention: { id: 'i', name: 'Be gentle at home' }, startDate: '2026-12-14', endDate: '2026-12-20', date: '2026-12-14', notes: null } as unknown as IntentionHold],
    });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Good afternoon, Aisha')).toBeTruthy();
    expect(screen.getByText(/^Monday 14 December · \d+ Rajab$/)).toBeTruthy();
    expect(await screen.findByText('Asr at 3:42 PM')).toBeTruthy();
    expect(screen.getByText('Salah today')).toBeTruthy();
    // Dhuhr isn't logged, so the day opens on it
    expect(screen.getByText('Now · Not logged yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Options for Dhuhr' })).toBeTruthy();
    expect(screen.getByLabelText('4 left')).toBeTruthy();
    expect(screen.getByText('Prayed')).toBeTruthy();
    // Dhuhr's time is now, until Asr's
    expect(screen.getByText('Now, until 3:42 PM')).toBeTruthy();
    expect(screen.getAllByRole('checkbox', { name: /: Upcoming$/ })).toHaveLength(3);
    // The Quran has its own place, and what was logged is at the end of the page, folded
    expect(screen.getByText('10 verses today')).toBeTruthy();
    expect(screen.queryByText('Al-Kahf · 10 verses read')).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Logged today/ })));
    expect(screen.getByText('Al-Kahf · 10 verses read')).toBeTruthy();
    await openTab(/^Goals/);
    expect(await screen.findByText('Be gentle at home')).toBeTruthy();
    expect(screen.getByText('This week, 14 to 20 December')).toBeTruthy();
  });

  it('TD-Logged: one tap logs Dhuhr as prayed with Undo; Undo clears it', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
    const circle = await screen.findByRole('checkbox', { name: /^Dhuhr: / });
    await act(async () => fireEvent.press(circle));
    expect(currentToast()).toMatchObject({ message: 'Dhuhr logged as prayed', action: 'Undo' });
    expect(outbox.entries.at(-1)).toMatchObject({
      method: 'POST',
      path: '/tracking/prayers/daily',
      body: { prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14' },
    });
    // The day was known: a 409 would update the log already there (not a blind tap)
    expect((outbox.entries.at(-1)!.vars as { blind?: boolean }).blind).toBeUndefined();
    // In its row, and over the day, which shows it for a moment
    expect(await screen.findAllByText('Prayed')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Options for Dhuhr' })).toBeTruthy();
    await act(async () => currentToast()!.onAction!());
    // The create was never sent, so the two cancel out
    expect(outbox.pendingCount).toBe(0);
    await waitFor(() => expect(screen.queryByText('Prayed')).toBeNull());
    expect(screen.getByRole('checkbox', { name: 'Fajr: Log when ready' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Dhuhr: Now, until 3:42 PM' })).not.toBeChecked();
  });

  it('opens on Isha while it waits, with tomorrow’s Fajr said to be tomorrow’s, also once it’s logged', async () => {
    at(new Date(2026, 11, 14, 23, 22));
    mockApi();
    await renderScreen(<TodayScreen />);
    expect(await screen.findByRole('button', { name: 'Options for Isha' })).toBeTruthy();
    expect(screen.getByText('Fajr tomorrow at 5:39 AM')).toBeTruthy();
    expect(screen.queryByText(/^in \d/)).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: 'Isha: Now' })));
    expect(await screen.findByRole('checkbox', { name: 'Isha: Prayed' })).toBeTruthy();
    expect(screen.getByText('Fajr tomorrow at 5:39 AM')).toBeTruthy();
    // Late, and one of five done: what was done is said, and not what wasn't
    expect(screen.getByLabelText('1 done today')).toBeTruthy();
  });

  it('after midnight last night’s Isha has a row until Fajr, and is logged on its own day', async () => {
    at(new Date(2026, 11, 15, 0, 30));
    mockApi({ summary: summaryOf('2026-12-15'), times: { ...TIMES, date: '2026-12-15' } });
    const daily = jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue({ items: [], total: 0, ...PAGE });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Isha, last night')).toBeTruthy();
    expect(daily).toHaveBeenCalledWith('2026-12-14');
    const circle = screen.getByRole('checkbox', { name: 'Isha: Last night · Log when ready' });
    await act(async () => fireEvent.press(circle));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', body: { prayerName: 'ISHA', prayerStatusId: 's-on', date: '2026-12-14' } });
    expect(await screen.findByRole('checkbox', { name: 'Isha: Last night · Prayed' })).toBeChecked();
    expect(screen.getByText('Fajr at 5:38 AM, in 5 h 8 min')).toBeTruthy();
    // The row under it is still the new day's own
    expect(screen.getAllByRole('checkbox', { name: /: Upcoming$/ })).toHaveLength(5);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Isha, .*Last night/ })));
    expect(await screen.findByText(/^Last night at \d+:\d+ [AP]M · everything here is optional$/)).toBeTruthy();
  });

  it('someone who began today has no last night to be asked about', async () => {
    at(new Date(2026, 11, 15, 0, 30));
    signIn({ createdAt: new Date(2026, 11, 15, 0, 5).toISOString() } as never);
    mockApi({ summary: summaryOf('2026-12-15'), times: { ...TIMES, date: '2026-12-15' } });
    const daily = jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue({ items: [], total: 0, ...PAGE });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Fajr at 5:38 AM, in 5 h 8 min')).toBeTruthy();
    expect(screen.queryByText(/last night/i)).toBeNull();
    expect(daily).not.toHaveBeenCalled();
  });

  it('a second tap on a circle takes the log back whole; Undo returns it with its place and note', async () => {
    const atHome = { prayerLocationId: 'p-home', prayerLocation: { id: 'p-home', name: 'Home', isDefault: true }, khushuRating: 4, notes: 'With Yusuf' };
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on', atHome)] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Prayed · Home');
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: 'Fajr: Prayed · Home' })));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/daily/log-FAJR' });
    expect(currentToast()).toMatchObject({ message: 'Fajr cleared', action: 'Undo' });
    await act(async () => currentToast()!.onAction!());
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', body: { prayerName: 'FAJR', prayerStatusId: 's-on', prayerLocationId: 'p-home', khushuRating: 4, notes: 'With Yusuf' } });
  });

  // Rizwan's Fajr: "Not prayed" by mistake, and a press on the circle to put it right said "Made up"
  it.each([
    ['Prayed', 's-on', 'Fajr logged as prayed'],
    ['Made up', 's-qada', 'Fajr logged as made up'],
  ])('the circle of a prayer that stands as not prayed opens its four choices, and changes nothing by itself: %s', async (choice, prayerStatusId, message) => {
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-missed')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
    await act(async () => fireEvent.press(await screen.findByRole('checkbox', { name: 'Fajr: Not prayed, make up when you can' })));
    expect(outbox.entries).toHaveLength(0);
    expect(screen.getAllByRole('radio').filter((r) => /^(Prayed|Not prayed|Made up)/.test(String(r.props.accessibilityLabel))).slice(0, 4).map((r) => String(r.props.accessibilityLabel ?? '').split(',')[0])).toEqual(['Prayed', 'Prayed later', 'Not prayed', 'Made up']);
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${choice}(,|$)`) })));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Done' })));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', body: { prayerStatusId } });
    expect(currentToast()).toMatchObject({ message, action: 'Undo' });
  });

  it('the same on a past day’s page (Worship, Rhythm)', async () => {
    mockApi();
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue({ items: [dayLog('FAJR', 's-missed', { date: '2026-12-12T00:00:00.000Z' })], total: 1, ...PAGE });
    await renderScreen(<SalahDay day="2026-12-12" />);
    await act(async () => fireEvent.press(await screen.findByRole('checkbox', { name: 'Fajr: Not prayed, make up when you can' })));
    expect(outbox.entries).toHaveLength(0);
    expect(screen.getByRole('radio', { name: /^Prayed(,|$)/ })).toBeTruthy();
  });

  it('shows today’s tasks and ticks one off in place, with Undo; it stays where it was', async () => {
    const task = (id: string, title: string): Task => ({ id, title, date: '2026-12-14T00:00:00.000Z', intentionId: null, taskStatusId: 't-todo', taskPriorityId: null, notes: null }) as unknown as Task;
    mockApi({ tasks: [task('a', 'Call my mother'), task('b', 'Buy dates')] });
    // Only the day itself has them: nothing carried over, nothing coming up
    const onDay = { items: [task('a', 'Call my mother'), task('b', 'Buy dates')], total: 2, ...PAGE };
    jest.spyOn(intentionsApi, 'tasks').mockImplementation(async (q) => ((q as { startDate?: string })?.startDate === '2026-12-14' && (q as { endDate?: string }).endDate === '2026-12-14' ? onDay : { items: [], total: 0, ...PAGE }) as never);
    await renderScreen(<TodayScreen />);
    const circle = await screen.findByRole('checkbox', { name: 'Call my mother: To do' });
    // The three statuses have reached the device
    await waitFor(() => expect(queryClient.getQueryData(taskKeys.statuses)).toHaveLength(3));
    await act(async () => fireEvent.press(circle));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/tracking/tasks/a' });
    // Where it stands and nothing else: words changed on another device stay changed
    expect(outbox.entries.at(-1)!.body).toEqual({ taskStatusId: 't-done' });
    expect(currentToast()).toMatchObject({ message: '“Call my mother” marked done', action: 'Undo' });
    await screen.findByRole('checkbox', { name: 'Call my mother: Done' });
    const names = () => screen.getAllByRole('checkbox', { name: /To do|Done/ }).map((c) => c.props.accessibilityLabel);
    expect(names()).toEqual(['Call my mother: Done', 'Buy dates: To do']);
    // Again: back on the list
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: 'Call my mother: Done' })));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', body: { taskStatusId: 't-todo' } });
  });

  it('never says there’s still time for Fajr when sunrise isn’t known (times typed in by hand)', () => {
    const at = (hour: number) => new Date(2026, 11, 14, hour, 30);
    const fajr = (now: Date, sunrise: string | null) => rowWords(buildDay({ day: '2026-12-14', times: TIMES, logs: [], friday: null, now }), now, sunrise)[0];
    expect(fajr(at(10), null)).toEqual({ due: false });
    expect(fajr(at(6), null)).toEqual({ due: false });
    expect(fajr(at(6), '06:55')).toEqual({ due: true, note: 'Now, until 6:55\u00a0AM' });
    expect(fajr(at(10), '06:55')).toEqual({ due: false });
  });

  it('adds a task without leaving Today', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    // With no task for today, the tabs open on the routine
    await openTab(/^Tasks/);
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: 'Add a task' })));
    expect(await screen.findByLabelText('Task')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('adds a task from the top of the page, and shows where it goes', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    expect(screen.getByRole('radio', { name: /^Routine/ })).toBeChecked();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Task, add one' })));
    expect(await screen.findByLabelText('Task')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /^Tasks/, includeHiddenElements: true })).toBeChecked();
  });

  it('TD-Offline: the toast says it is saved on this device', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await waitFor(() => expect(trackingPrayersApi.statuses).toHaveBeenCalled());
    markUnreachable();
    await act(async () => fireEvent.press(await screen.findByRole('checkbox', { name: /^Dhuhr: / })));
    expect(currentToast()?.message).toBe('Dhuhr logged · saved on this device, will sync');
  });

  it('TD-Prayer-detail: the row opens the details sheet; Not prayed hides place and presence', async () => {
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38 AM, / })));
    expect(await screen.findByText('Today at 5:38 AM · everything here is optional')).toBeTruthy();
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
    await screen.findByText('Asr at 3:42 PM');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38 AM, / })));
    await screen.findByText('Masjid');
    await act(async () => fireEvent.press(screen.getByText('Add a place')));
    expect(await screen.findByText('It joins Home, Masjid and Work in your list of places to pray.')).toBeTruthy();
    expect(screen.getByText('2 to 100 characters')).toBeTruthy();
    await act(async () => fireEvent.changeText(screen.getByLabelText('Name'), 'University prayer room'));
    await act(async () => fireEvent.press(screen.getByText('Add place')));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', path: '/customization/prayer-locations', body: { name: 'University prayer room' } });
    // Back on the details, with the new place chosen
    expect(await screen.findByText('Today at 5:38 AM · everything here is optional')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('togglebutton', { name: 'University prayer room' }).props.accessibilityState).toMatchObject({ checked: true }));
    await act(async () => fireEvent.press(screen.getByText('Done')));
    const placeId = outbox.entries.find((e) => e.path === '/customization/prayer-locations')!.clientId;
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/tracking/prayers/daily/log-FAJR', body: { prayerLocationId: placeId } });
    expect(currentToast()?.message).toBe('Fajr saved');
  });

  it('TD-Prayer-detail: Done stays enabled with a note too long, and sends nothing (GR-Study-note-error)', async () => {
    const nativeFocus = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default.focus as jest.Mock;
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38 AM, / })));
    await act(async () => fireEvent.changeText(await screen.findByLabelText('Note'), 'x'.repeat(513)));
    expect(screen.getByText('Notes can be up to 500 characters. This one is 513.')).toBeTruthy();
    const queued = outbox.entries.length;
    expect(screen.getByRole('button', { name: 'Done' })).not.toBeDisabled();
    nativeFocus.mockClear();
    await act(async () => fireEvent.press(screen.getByText('Done')));
    expect(outbox.entries.length).toBe(queued);
    expect(nativeFocus).toHaveBeenCalled();
    // Still open on the details, to cut the note down
    expect(screen.getByText('Today at 5:38 AM · everything here is optional')).toBeTruthy();
  });

  describe('offline at the Masjid: the unsent row keeps isDefault, so a past day says "at the masjid"', () => {
    const masjidLine = () => {
      const summary = queryClient.getQueryData<ReturnType<typeof summaryOf>>(trackingSummaryKeys.day('2026-12-14'));
      return prayersLine(summary!, () => false);
    };

    it('choosing the Masjid in the details sheet', async () => {
      mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
      await renderScreen(<TodayScreen />);
      await screen.findByText('Asr at 3:42 PM');
      markUnreachable();
      await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38 AM, / })));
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
      await screen.findByText('Asr at 3:42 PM');
      markUnreachable();
      await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38 AM, / })));
      await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
      expect(masjidLine()).toBeNull();
      await act(async () => currentToast()!.onAction!());
      expect(outbox.entries.at(-1)).toMatchObject({ method: 'POST', body: { prayerLocationId: 'p-masjid' } });
      expect(masjidLine()).toBe('Fajr · 1 at the masjid');
    });
  });

  it('Clear this log: DELETE, back to Log when ready, with Undo', async () => {
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('FAJR', 's-on')] }) });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Fajr, 5:38 AM, / })));
    await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'DELETE', path: '/tracking/prayers/daily/log-FAJR' });
    expect(currentToast()).toMatchObject({ message: 'Fajr cleared', action: 'Undo' });
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Fajr: Log when ready' })).toBeTruthy());
  });

  it('TD-First-day: somewhere to read, a routine to begin small, something to log, and a way to hold an intention', async () => {
    signIn({ createdAt: '2026-12-14T08:00:00.000Z' });
    mockApi();
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Read the Quran here')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Routine' })).toBeChecked();
    expect(screen.getByRole('button', { name: /^Log something/ })).toBeTruthy();
    expect(screen.queryByText(/^Logged today/)).toBeNull();
    // Nothing was added to the five prayers, so nothing stands under them
    expect(screen.getByText('Salah today')).toBeTruthy();
    expect(screen.queryByTestId('other-ibadah')).toBeNull();
    await openTab(/^Goals/);
    expect(screen.getByRole('button', { name: 'Hold an intention' })).toBeTruthy();
  });

  it('121: after starting again, the day the earlier entries go stands there in place of Welcome back', async () => {
    mockApi();
    jest.spyOn(trackingSummaryApi, 'days').mockResolvedValue({ startDate: '2026-12-12', endDate: '2026-12-13', days: [] });
    keep.state.setState({ standing: 'open', apart: { due: '2027-01-11T10:00:00.000Z' } });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Your earlier entries are erased on 11 January')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Get them back$/ })).toBeTruthy();
    expect(screen.queryByText('Welcome back')).toBeNull();
    // Closed for the day, and nothing takes its place
    await act(async () => fireEvent.press(screen.getByTestId('note-close')));
    await act(async () => jest.advanceTimersByTime(400));
    expect(screen.queryByText(/are erased on/)).toBeNull();
    expect(screen.queryByText('Welcome back')).toBeNull();
    // Its way back stays at the end of the page
    expect(screen.getByText('Get your earlier entries back')).toBeTruthy();
    await act(async () => keep.state.setState({ standing: 'closed', apart: null }));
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
    expect(screen.getByLabelText('Welcome back. There is nothing to catch up on. Begin wherever you are. Log Dhuhr')).toBeTruthy();
    expect(screen.getByText('Log Dhuhr')).toBeTruthy();
    // Nothing is taken away: the whole day is there to begin from
    expect(screen.getByText('Log something else')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start reading' })).toBeTruthy();
    // It stays while they log, so the circles don't move under the finger; its button goes on to what is still open
    mockApi({ summary: summaryOf('2026-12-14', { dailyPrayers: [dayLog('ZUHR', 's-on')] }) });
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
    expect(await screen.findByRole('checkbox', { name: /^Dhuhr: Prayed/ })).toBeTruthy();
    expect(screen.getByText('Welcome back')).toBeTruthy();
    expect(screen.queryByText('Log Dhuhr')).toBeNull();
  });

  it('TD-Friday: the Jumu’ah banner and Jumu’ah in place of Dhuhr', async () => {
    at(new Date(2026, 11, 18, 11, 0));
    mockApi({ summary: summaryOf('2026-12-18'), times: { ...TIMES, date: '2026-12-18', jumuah: '12:33' } });
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('It’s Jumu’ah')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /^Jumu’ah: / })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Dhuhr/ })).toBeNull();
  });

  it('on a Friday a woman is asked for Dhuhr, and either can be chosen in its details', async () => {
    at(new Date(2026, 11, 18, 13, 30));
    signIn({ sex: 'FEMALE' });
    mockApi({ summary: summaryOf('2026-12-18'), times: { ...TIMES, date: '2026-12-18', jumuah: '12:33' } });
    const enqueue = jest.spyOn(outbox, 'enqueue');
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Surah Al-Kahf and salawat on the Prophet ﷺ, if you’d like.')).toBeTruthy();
    // Read again after the tap, the day has it: the server here is made up and would otherwise say that nothing was logged
    mockApi({ summary: summaryOf('2026-12-18', { dailyPrayers: [dayLog('ZUHR', 's-on')] }), times: { ...TIMES, date: '2026-12-18', jumuah: '12:33' } });
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
    expect(lastWrite(enqueue)).toMatchObject({ prayerName: 'ZUHR', date: '2026-12-18' });
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr, / })));
    await act(async () => fireEvent.press(await screen.findByRole('radio', { name: 'Jumu’ah' })));
    expect(screen.getByRole('radio', { name: 'Jumu’ah' })).toBeChecked();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Done' })));
    await waitFor(() => {
      const last = lastWrite(enqueue) as { prayerName?: string; body?: { prayerName?: string } };
      expect(last).toMatchObject({ date: '2026-12-18' });
      expect(last.body?.prayerName ?? last.prayerName).toBe('JUMMAH');
    });
  });

  it('a note over the day closes at once, nothing takes its place that day, and it doesn’t come back for the same thing', async () => {
    const friday = async (day: number) => {
      at(new Date(2026, 11, day, 11, 0));
      mockApi({ summary: summaryOf(`2026-12-${day}`), times: new ApiError(404, 'NOT_FOUND', 'Not configured') });
      const view = await renderScreen(<TodayScreen />);
      await screen.findByText('Salah today');
      return view;
    };
    const first = await friday(18);
    // Both have something to say, and one says it; the other is a line at the end of the page meanwhile
    expect(await screen.findByText('Your prayer times aren’t set up yet')).toBeTruthy();
    expect(screen.queryByText('It’s Jumu’ah')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Set up prayer times' })).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Close “Your prayer times aren’t set up yet”' })));
    expect(screen.queryByTestId('note-strip')).toBeNull();
    // What matters is still found: the last lines of Today lead there
    await act(async () => fireEvent.press(screen.getByRole('link', { name: 'Set up prayer times' })));
    expect(mockPush).toHaveBeenCalledWith('/prayer-times');
    await first.unmount();

    // Come back the same day: the page stays quiet. A week later Friday says its own, and the closed one doesn't come back
    const again = await friday(18);
    expect(screen.queryByTestId('note-strip')).toBeNull();
    await again.unmount();
    await friday(25);
    expect(await screen.findByText('It’s Jumu’ah')).toBeTruthy();
    expect(screen.queryByText('Your prayer times aren’t set up yet')).toBeNull();
    expect(screen.getByRole('link', { name: 'Set up prayer times' })).toBeTruthy();
  });

  it('a day that can’t load says so even when something else was closed that day, and closes too', async () => {
    closeNote('friday:2026-12-14', '2026-12-14');
    mockApi();
    jest.spyOn(trackingSummaryApi, 'day').mockImplementation(fail500);
    await renderScreen(<TodayScreen />);
    expect(await screen.findByText('Couldn’t load today', {}, { timeout: 4000 })).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('note-close')));
    expect(screen.queryByText('Couldn’t load today')).toBeNull();
    const calls = jest.mocked(trackingSummaryApi.day).mock.calls.length;
    await act(async () => fireEvent.press(screen.getByRole('link', { name: 'Couldn’t load today. Try again' })));
    expect(jest.mocked(trackingSummaryApi.day).mock.calls.length).toBeGreaterThan(calls);
  }, 20_000);

  it('prayer times not set up: a note that leads to Prayer times', async () => {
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
    expect(screen.getByLabelText('Couldn’t load today. Your entries are safe. Try again')).toBeTruthy();
    // flows/00: never the danger Notice, which is announced as an alert
    expect(screen.queryByRole('alert')).toBeNull();
    // B2: logging never waits for the day's logs; the tap is blind (it never overwrites a log already there)
    expect(screen.getByRole('checkbox', { name: /^Dhuhr: / })).not.toBeDisabled();
    // The day's refresh once the tap is sent stays under way, to look at the screen meanwhile
    const refetch = hanging();
    day.mockImplementation(refetch.load);
    const calls = day.mock.calls.length;
    const enqueue = jest.spyOn(outbox, 'enqueue');
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
    expect(lastWrite(enqueue)).toMatchObject({ prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14', blind: true });
    expect(await screen.findByRole('checkbox', { name: /^Dhuhr: Prayed/ })).toBeTruthy();

    // B3 (rereview2-m12): sent, it still shows, and the day's refresh keeps the circles (no Skeletons)
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent).toEqual(['POST /tracking/prayers/daily']);
    await waitFor(() => expect(day.mock.calls.length).toBeGreaterThan(calls));
    expect(screen.queryByTestId('day-prayers-loading')).toBeNull();
    expect(screen.getByRole('checkbox', { name: /^Dhuhr: Prayed/ })).toBeTruthy();
    expect(screen.getByText('Couldn’t load today')).toBeTruthy();
    day.mockImplementation(fail500);
    await act(async () => refetch.end());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1_500)); // the query's one quiet retry
    });
    expect(screen.getByRole('checkbox', { name: /^Dhuhr: Prayed/ })).toBeTruthy();
    expect(screen.getByText('Couldn’t load today')).toBeTruthy();

    // A correction goes to the log the tap made, by its server id: never a second blind create
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr, / })));
    await act(async () => fireEvent.press(await screen.findByRole('radio', { name: /^Prayed later/ })));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Done' })));
    expect(lastWrite(enqueue)).toMatchObject({ id: 'srv-z', body: { prayerStatusId: 's-late' } });
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent.filter((r) => !r.endsWith('/insights'))).toEqual(['POST /tracking/prayers/daily', 'PUT /tracking/prayers/daily/srv-z']);
    expect(await screen.findByRole('checkbox', { name: /^Dhuhr: Prayed later/ })).toBeTruthy();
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
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent).toEqual(['POST /tracking/prayers/daily']);
    expect(await screen.findByRole('checkbox', { name: /^Dhuhr: Made up/ })).toBeTruthy();
    // A change now goes to that log, as seen
    const enqueue = jest.spyOn(outbox, 'enqueue');
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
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
    expect(await screen.findByText('Asr at 3:42 PM')).toBeTruthy();
    expect(screen.queryByText('Preparing today')).toBeNull();
  });

  it('offline on a cold start with no times on the device: never stuck on Preparing today', async () => {
    mockApi();
    markUnreachable();
    await renderScreen(<TodayScreen />);
    // Queries pause offline: the day can't load, so it says so instead of loading forever
    expect(await screen.findByText('Couldn’t load today')).toBeTruthy();
    // The shared LoadError's offline words: logging still saves on the device
    expect(screen.getAllByLabelText(/Logging still works/).length).toBeGreaterThan(0);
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
    expect(await screen.findByText('Asr at 3:42 PM')).toBeTruthy();
    expect(screen.getByText('Couldn’t load today')).toBeTruthy();
    expect(screen.queryByText('The prayers you’ve logged will show here once they load. You can log again then.')).toBeNull();

    // flows/00: "Offline: logging still works"
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
    // TD-Offline: the check, the prayer alone, no Undo (the log is there to clear)
    expect(currentToast()).toMatchObject({ message: 'Dhuhr logged · saved on this device, will sync', icon: 'check' });
    expect(currentToast()!.action).toBeUndefined();
    const entry = outbox.entries.at(-1)!;
    expect(entry).toMatchObject({ method: 'POST', path: '/tracking/prayers/daily', body: { prayerName: 'ZUHR', prayerStatusId: 's-on', date: '2026-12-14' } });
    // Made without seeing the day: marked, and the mark is never sent
    expect(entry.vars).toMatchObject({ blind: true });
    expect(entry.body).not.toHaveProperty('blind');
    // The circle shows the tap, though the day's logs never loaded
    expect(await screen.findByRole('checkbox', { name: /^Dhuhr: Prayed/ })).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Dhuhr, / })));
    await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
    expect(outbox.pendingCount).toBe(0);
    expect(await screen.findByRole('checkbox', { name: 'Dhuhr: Now, until 3:42 PM' })).toBeTruthy();

    // Back online: the day loads, and Fajr shows as logged earlier
    await act(async () => markReachable());
    expect(await screen.findByRole('checkbox', { name: /^Fajr: Prayed/ })).toBeTruthy();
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
    expect(await screen.findByText('Asr at 3:42 PM')).toBeTruthy();
    expect(screen.getByTestId('day-prayers-loading')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /^Fajr/ })).toBeNull();
    expect(await screen.findByLabelText('Loading the prayers')).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByRole('checkbox', { name: /^Fajr: Prayed/ })).toBeTruthy();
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
    // Still loading: no "Couldn't load" yet
    expect(screen.queryByText('Couldn’t load today')).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Dhuhr: / })));
    expect(outbox.entries.at(-1)!.vars).toMatchObject({ prayerName: 'ZUHR', blind: true });
    await act(async () => release());
    expect(await screen.findByRole('checkbox', { name: /^Fajr: Prayed/ })).toBeTruthy();
    // The tap, still unsent, is laid over the day that loaded
    expect(screen.getByRole('checkbox', { name: /^Dhuhr: Prayed/ })).toBeTruthy();
  });

  it('TD-More: Log something, with a tile for the usual kinds and a row for each other', async () => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Log something else/ })));
    expect(await screen.findByRole('header', { name: 'Log something' })).toBeTruthy();
    expect(screen.getByText('Witr, Duha, Tahajjud and more')).toBeTruthy();
    expect(screen.getByText('How a skill is going')).toBeTruthy();
  });

  it.each([
    ['Fast', '/worship?section=fasting&log=1'],
    ['Giving', '/worship?section=giving&log=1'],
    ['Quran', '/worship?section=quran&log=1'],
    ['Study', '/growth?section=study&log=1'],
    ['Move', '/growth?section=health&log=move'],
    ['Sleep', '/growth?section=health&log=sleep'],
  ])('the tile %s opens its own section, with its log sheet', async (name, href) => {
    mockApi();
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Log something else/ })));
    await act(async () => fireEvent.press(await screen.findByRole('button', { name })));
    await waitFor(() => expect(mockPush).toHaveBeenLastCalledWith(href));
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
    const isha = await screen.findByRole('checkbox', { name: /^Isha: / }, { timeout: 4000 });
    const enqueue = jest.spyOn(outbox, 'enqueue');
    await act(async () => fireEvent.press(isha));
    expect(lastWrite(enqueue)).toMatchObject({ prayerName: 'ISHA', blind: true });
    await waitFor(() => expect(outbox.pendingCount).toBe(0));
    expect(sent).toEqual(['POST /tracking/prayers/daily']);
    await waitFor(() => expect(trackingPrayersApi.daily).toHaveBeenCalledTimes(3));
    expect(screen.queryByTestId('day-prayers-loading')).toBeNull();
    expect(screen.getByRole('checkbox', { name: /^Isha: Prayed/ })).toBeTruthy();
  }, 20_000);

  it('offline with the day’s logs unknown: the circles show and log (blind); once loaded, the logged prayer', async () => {
    mockApi();
    jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue(page([dayLog('FAJR', 's-on', { date: '2026-12-12T00:00:00.000Z' })]));
    await fetchPrayerStatuses();
    markUnreachable();
    await renderScreen(<SalahDay day="2026-12-12" />);
    expect(await screen.findByRole('checkbox', { name: /^Isha: / })).toBeTruthy();
    expect(screen.queryByText('The prayers you’ve logged will show here once they load. You can log again then.')).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: /^Isha: / })));
    expect(outbox.entries.at(-1)).toMatchObject({ body: { prayerName: 'ISHA', prayerStatusId: 's-on', date: '2026-12-12' } });
    expect(outbox.entries.at(-1)!.vars).toMatchObject({ blind: true });
    expect(await screen.findByRole('checkbox', { name: /^Isha: Prayed/ })).toBeTruthy();
    expect(currentToast()!.action).toBeUndefined();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: /^Isha, / })));
    await act(async () => fireEvent.press(await screen.findByText('Clear this log')));
    expect(outbox.pendingCount).toBe(0);
    await act(async () => markReachable());
    expect(await screen.findByRole('checkbox', { name: /^Fajr: Prayed/ })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /^Isha: (?!Prayed)/ })).toBeTruthy();
  });
});

describe('a Quran habit', () => {
  const quran = (spans: object = {}) => ({ id: 'q', kind: 'QURAN', name: 'Quran', refId: null, part: 'MORNING', order: 0, archivedAt: null, spans: [{ startDate: '2026-12-01', endDate: null, unit: 'PAGES', target: 1, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [], ...spans }] }) as unknown as RoutineItem;
  const PLACE = { id: 'p', surah: 67, verse: 1, date: '2026-12-13', changed: 1 };
  const show = async (places: QuranPlace[], summary = summaryOf('2026-12-14')) => {
    at(new Date(2026, 11, 14, 14, 0));
    signIn();
    mockApi({ summary });
    mockRoutine({ items: [quran()] });
    jest.spyOn(worshipApi, 'quranKept').mockResolvedValue({ places, marks: [], notes: [] });
    await renderScreen(<TodayScreen />);
  };

  it('goes on from where they stopped, in the Quran’s own place', async () => {
    await show([PLACE]);
    expect(await screen.findByText('You stopped at verse 1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Read on, Al-Mulk, verse 1' }));
    expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/^\/quran\/read#67:1\./));
  });
  it('stands there with the Quran and nowhere else, also for someone who doesn’t read here', async () => {
    await show([]);
    const place = within(await screen.findByTestId('quran-today'));
    expect(await place.findByText('1 page · Morning')).toBeTruthy();
    expect(place.getByText('Read the Quran here')).toBeTruthy();
    expect(within(screen.getByTestId('day-tabs')).queryByText('1 page · Morning')).toBeNull();
  });
  it('is folded away once it was done before they came, one press from its row', async () => {
    await show([PLACE], summaryOf('2026-12-14', { quran: [{ id: 'l', surahName: 'Al-Mulk', surahNumber: 67, versesCount: 15, fromVerse: 1, toVerse: 15 }] }));
    expect(await screen.findByText('You stopped at verse 1 · 15 verses today')).toBeTruthy();
    const place = within(screen.getByTestId('quran-today'));
    await act(async () => fireEvent.press(await place.findByRole('button', { name: /^1 done/ })));
    expect(place.getByLabelText(/^Quran: Done/)).toBeTruthy();
  });
});

describe('the parts of the day', () => {
  const habit = (id: string, over: object) => ({ id, kind: 'CUSTOM', name: id, refId: null, part: 'ANY', order: 0, archivedAt: null, spans: [{ startDate: '2026-12-01', endDate: null, unit: 'TIMES', target: 1, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] }], ...over }) as unknown as RoutineItem;
  const show = async (items: RoutineItem[], tasks: Task[] = []) => {
    mockApi({ tasks });
    mockRoutine({ items });
    await renderScreen(<TodayScreen />);
    await screen.findByText('Asr at 3:42 PM');
  };

  it('puts the worship that was added under the five prayers, set apart, and the rest under Routine', async () => {
    await show([habit('Walk', {}), habit('istighfar', { kind: 'DHIKR', name: 'Istighfar' }), habit('witr', { name: 'Pray Witr' }), habit('book', { name: 'A book', ibadah: true })]);
    const added = within(await screen.findByTestId('other-ibadah'));
    expect(screen.getByText('Ibadah today')).toBeTruthy();
    expect(screen.queryByText('Salah today')).toBeNull();
    expect(added.getByRole('header', { name: 'Beyond the five' })).toBeTruthy();
    expect(added.getByText('0 of 3 done')).toBeTruthy();
    for (const name of ['Istighfar', 'Pray Witr', 'A book']) expect(added.getByText(name)).toBeTruthy();
    expect(added.queryByText('Walk')).toBeNull();
    const tabs = within(screen.getByTestId('day-tabs'));
    expect(tabs.getByText('Walk')).toBeTruthy();
    expect(tabs.queryByText('Istighfar')).toBeNull();
  });

  it('shows three of them and the rest a press away; a tick moves nothing', async () => {
    await show(['Dua', 'Duha', 'Witr', 'Salawat', 'Tasbih'].map((name) => habit(name, {})));
    const added = within(await screen.findByTestId('other-ibadah'));
    expect(added.getAllByRole('checkbox')).toHaveLength(3);
    markUnreachable();
    await act(async () => fireEvent.press(added.getByRole('checkbox', { name: /^Dua: / })));
    expect(added.getAllByRole('checkbox').map((c) => String(c.props.accessibilityLabel).split(':')[0])).toEqual(['Dua', 'Duha', 'Witr']);
    expect(await added.findByText('1 of 5 done')).toBeTruthy();
    await act(async () => fireEvent.press(added.getByRole('button', { name: /^Show 2 more/ })));
    expect(added.getAllByRole('checkbox')).toHaveLength(5);
  });

  it('opens on the tasks while there is one to do, and stays where they put it', async () => {
    const task = { id: 'a', title: 'Call my mother', date: '2026-12-14T00:00:00.000Z', intentionId: null, taskStatusId: 't-todo', taskPriorityId: null, notes: null } as unknown as Task;
    await show([habit('Walk', {})], [task]);
    expect(await screen.findByRole('radio', { name: /^Tasks \d/ })).toBeChecked();
    await openTab(/^Routine/);
    expect(within(screen.getByTestId('day-tabs')).getByText('Walk')).toBeTruthy();
    await act(async () => void queryClient.invalidateQueries({ queryKey: taskKeys.statuses }));
    expect(screen.getByRole('radio', { name: /^Routine/ })).toBeChecked();
  });

  it('a log made while the page shows yesterday is for yesterday', async () => {
    await show([habit('Walk', {})]);
    await act(async () => void (await new Promise((r) => setTimeout(r, 900))));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'More ways to use the bar' })));
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: 'Yesterday' })));
    await act(async () => fireEvent.press(await screen.findByRole('button', { name: /^Log something for yesterday/ })));
    expect(await screen.findByRole('header', { name: 'Log for yesterday' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dhikr' })).toBeNull();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Fast' })));
    await waitFor(() => expect(mockPush).toHaveBeenLastCalledWith('/worship?section=fasting&log=1&day=2026-12-13'));
  });
});
