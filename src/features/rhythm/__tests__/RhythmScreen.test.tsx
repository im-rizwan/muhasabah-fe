import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ApiError } from '@/api/errors';
import { queryClient } from '@/api/query-client';
import { rhythmApi, type RangeInsights } from '@/api/rhythm';
import { trackingSummaryApi } from '@/api/tracking-summary';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import type { QueuedMutation } from '@/sync/types';
import { localDay } from '@/features/today/date';
import { renderScreen, resetScreenState, signIn, summaryOf } from '@/features/today/test-utils';
import { addDays, addMonths, longDay, monthStart, monthTitle, rangeWords, weekStart } from '../dates';
import { __resetRhythmCopiesForTests } from '../queries';
import * as shades from '../shades';
import { RhythmScreen } from '../ui/RhythmScreen';
import { decemberInsights, emptyInsights } from '../__testutils__/insights';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, setParams: jest.fn() },
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});

const today = localDay();
const monthFirst = monthStart(today);

/** decemberInsights moved to this month: the same counts, on days of this month up to today. */
function thisMonth(): RangeInsights {
  const base = decemberInsights();
  // The design's 14 December (prayer and Quran: a light day, two prayers) lands on today
  const days = [...base.days]
    .reverse()
    .map((d, i) => ({ ...d, date: addDays(today, -i) }))
    .filter((d) => d.date >= monthFirst)
    .reverse();
  return { ...base, startDate: monthFirst, endDate: today, days };
}
const kept = thisMonth().days.length;
/** Lets answers already on their way land inside the test. */
const settle = () => act(async () => await new Promise((r) => setTimeout(r, 50)));
const LOGGED = `You logged something on ${kept} ${kept === 1 ? 'day' : 'days'}.`;

function serve(answer: (start: string, end: string) => RangeInsights | Promise<RangeInsights> = (s, e) => ({ ...thisMonth(), startDate: s, endDate: e })) {
  return jest.spyOn(rhythmApi, 'insights').mockImplementation(async (s, e) => answer(s, e));
}

beforeEach(() => {
  __resetRhythmCopiesForTests();
  signIn({ timezone: 'UTC', createdAt: '2025-01-01T09:00:00.000Z' });
});
afterEach(() => {
  resetScreenState();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('opens on this month: the calendar, the shades link, two totals and the reports (RH-Month)', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText(LOGGED)).toBeTruthy();
  expect(call).toHaveBeenCalledWith(monthFirst, today);
  expect(call).toHaveBeenCalledTimes(1);
  expect(screen.getAllByText(monthTitle(today)).length).toBeGreaterThanOrEqual(2);
  expect(screen.getByRole('button', { name: 'Later' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Earlier' })).not.toBeDisabled();
  expect(screen.getByText('Days logged')).toBeTruthy();
  expect(screen.getByText(`Prayers in ${monthTitle(today).split(' ')[0]}`)).toBeTruthy();
  expect(screen.getByText('61 logged · 18 at the masjid')).toBeTruthy();
  expect(screen.getByText('2,450 dhikr · 5 fasts · 4 acts of giving')).toBeTruthy();
  // Each passed day is a button named for screen readers; days ahead are not
  expect(screen.getByRole('button', { name: `${longDay(today, today)}: ${'a light day'}` })).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: /^Quran/ }));
  expect(router.push).toHaveBeenCalledWith(`/rhythm/quran?period=month&from=${monthFirst}&to=${today}`);
});

it('steps back a month and forward again, reading each month once', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('button', { name: 'Earlier' }));
  const before = monthStart(addDays(monthFirst, -1));
  expect(await screen.findByText(monthTitle(before), { exact: true }, { timeout: 2000 })).toBeTruthy();
  await waitFor(() => expect(call).toHaveBeenCalledWith(before, addDays(monthFirst, -1)));
  expect(screen.getByRole('button', { name: 'Later' })).not.toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Later' }));
  expect(await screen.findByText(LOGGED)).toBeTruthy();
  expect(call).toHaveBeenCalledTimes(2);
});

it('with prayer chosen, shades by the five and offers the prayer report (RH-Filter-prayer)', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Prayer' }));
  expect(await screen.findByText(/^Prayers logged on \d+ days?\.$/)).toBeTruthy();
  expect(screen.getByText(/With prayer chosen, a day gets deeper/)).toBeTruthy();
  expect(screen.getByText('At the masjid')).toBeTruthy();
  expect(screen.getByText('Each prayer, how and where')).toBeTruthy();
  expect(screen.queryByText('How the shades work')).toBeNull();
  expect(screen.getByRole('button', { name: `${longDay(today, today)}, prayer: 2 prayers` })).toBeTruthy();
});

it('a week shows each area by day and that week’s counts, with no area chips (RH-Week)', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Week' }));
  expect(await screen.findByText('Each area, each day')).toBeTruthy();
  const start = weekStart(today);
  expect(screen.getByText(rangeWords(start, addDays(start, 6), today))).toBeTruthy();
  expect(call).toHaveBeenCalledWith(start, today);
  expect(await screen.findByText('This week')).toBeTruthy();
  expect(screen.getByText('Prayers logged')).toBeTruthy();
  expect(screen.getByText('Days with health logged')).toBeTruthy();
  expect(screen.queryByText('Everything')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Earlier' }));
  expect(await screen.findByText('That week')).toBeTruthy();
});

it('the last 3 months names the reports without totals (RH-Quarter)', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Quarter' }));
  expect(await screen.findByText('Last 3 months')).toBeTruthy();
  expect(await screen.findByText('Prayers logged')).toBeTruthy();
  expect(screen.queryByText('61 logged · 18 at the masjid')).toBeNull();
  expect(screen.getByText('Intentions and tasks')).toBeTruthy();
});

it('Custom opens the sheet; this year so far scrolls sideways (RH-Custom, RH-Year)', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Custom' }));
  expect(await screen.findByRole('header', { name: 'Choose the dates' }, { timeout: 2000 })).toBeTruthy();
  expect(screen.getByText('Last 30 days')).toBeTruthy();
  expect(screen.getByText(/^Ramadan \d{4}$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: /This year so far/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show these dates' }));
  expect(await screen.findByText('Swipe sideways to see the whole year. It opens on the most recent weeks.')).toBeTruthy();
  const jan1 = `${today.slice(0, 4)}-01-01`;
  expect(call).toHaveBeenCalledWith(jan1, today);
  await waitFor(() => expect(screen.queryByText('Show these dates')).toBeNull(), { timeout: 2000 });
  expect(screen.getByText('This year so far')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Change' })).toBeTruthy();
});

it('Cancel on a first custom choice goes back to the period before', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Custom' }));
  await screen.findByText('Show these dates');
  // Back on Android, or the scrim
  await act(async () => {
    const modal = screen.container.queryAll((n) => typeof n.props.onRequestClose === 'function')[0]!;
    fireEvent(modal, 'requestClose');
  });
  await waitFor(() => expect(screen.queryByText('Show these dates')).toBeNull(), { timeout: 2000 });
  expect(screen.getByRole('radio', { name: 'Month', checked: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Later' })).toBeTruthy();
});

it('an end before the start says so under To (RH-Custom-error)', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Custom' }));
  await screen.findByText('Show these dates');
  await fireEvent.press(screen.getByRole('radio', { name: /Choose the dates/ }));
  // From: today (the picker opens on the last 3 months' first month, so step on to this one)
  await fireEvent.press(screen.getByRole('combobox', { name: 'From' }));
  const [d, m] = [Number(today.slice(8)), monthTitle(today).split(' ')[0]];
  for (let month = monthStart(addDays(addMonths(today, -3), 1)); month < monthFirst; ) {
    month = addMonths(month, 1);
    await fireEvent.press(await screen.findByRole('button', { name: monthTitle(month).split(' ')[0] }));
  }
  await fireEvent.press(await screen.findByRole('button', { name: `${d} ${m}, today` }));
  await fireEvent.press(screen.getByRole('button', { name: /^Choose / }));
  // To: the day before
  await fireEvent.press(await screen.findByRole('combobox', { name: 'To' }, { timeout: 2000 }));
  const yesterday = addDays(today, -1);
  if (yesterday.slice(0, 7) !== today.slice(0, 7)) await fireEvent.press(screen.getByRole('button', { name: monthTitle(yesterday).split(' ')[0] }));
  await fireEvent.press(await screen.findByRole('button', { name: `${Number(yesterday.slice(8))} ${monthTitle(yesterday).split(' ')[0]}` }));
  await fireEvent.press(screen.getByRole('button', { name: /^Choose / }));
  expect(await screen.findByText('The end date is before the start date. Choose a later one.', {}, { timeout: 2000 })).toBeTruthy();
});

it('a day opens its sheet with what was logged (RH-Day)', async () => {
  serve();
  const summary = jest.spyOn(trackingSummaryApi, 'day').mockResolvedValue(
    summaryOf(today, {
      dailyPrayers: [
        { id: 'a', prayerName: 'FAJR', prayerStatusId: 's-on', prayerStatus: { id: 's-on', name: 'PRAYED_ON_TIME' }, date: `${today}T00:00:00.000Z` },
        { id: 'b', prayerName: 'ZUHR', prayerStatusId: 's-on', prayerStatus: { id: 's-on', name: 'PRAYED_ON_TIME' }, date: `${today}T00:00:00.000Z` },
      ],
      quran: [{ id: 'q', surahName: 'Al-Kahf', surahNumber: 18, versesCount: 203 }],
    } as never)
  );
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  expect(summary).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: `${longDay(today, today)}: a light day` }));
  expect(await screen.findByText('What you logged')).toBeTruthy();
  expect(await screen.findByText('Fajr and Dhuhr')).toBeTruthy();
  expect(screen.getByText('Al-Kahf · 203 verses')).toBeTruthy();
  expect(screen.getByText(/^A light day · 2 areas · /)).toBeTruthy();
  expect(screen.getByText('Nothing logged for dhikr, fasts, giving, study, skills, health or tasks that day.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Open this day' }));
  expect(router.navigate).toHaveBeenCalledWith('/today');
});

it('how the shades work (RH-Shades)', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('button', { name: 'How the shades work' }));
  expect(await screen.findByText(/It isn’t a score, and a quiet day is just a quiet day\./)).toBeTruthy();
  expect(screen.getByLabelText('A deeply present day: 7 areas or more')).toBeTruthy();
  expect(screen.getByText('Outlined squares are days still ahead.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
});

it('opening a sheet doesn’t draw and name every square again', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  const naming = jest.spyOn(shades, 'describeDay');
  await fireEvent.press(screen.getByRole('button', { name: 'How the shades work' }));
  expect(await screen.findByText('Outlined squares are days still ahead.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  expect(naming).not.toHaveBeenCalled();
});

it('a new account with nothing logged: nothing to look back on yet, and Go to Today (RH-Empty)', async () => {
  signIn({ timezone: 'UTC', createdAt: `${today}T08:00:00.000Z` });
  serve((s, e) => emptyInsights(s, e));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('Nothing to look back on yet')).toBeTruthy();
  expect(screen.getByText('Your days fill in as you log.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Earlier' })).toBeDisabled();
  expect(screen.queryByText('Everything')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Go to Today' }));
  expect(router.navigate).toHaveBeenCalledWith('/today');
});

it('an older account with a quiet month keeps the calendar and leaves the totals out', async () => {
  serve((s, e) => emptyInsights(s, e));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('Your days fill in as you log.')).toBeTruthy();
  expect(screen.queryByText('Nothing to look back on yet')).toBeNull();
  expect(screen.queryByText('Look closer')).toBeNull();
});

it('loading shows quiet blocks after 400 ms (RH-Loading)', async () => {
  let answer: (v: RangeInsights) => void = () => undefined;
  serve((s, e) => new Promise((resolve) => (answer = () => resolve({ ...thisMonth(), startDate: s, endDate: e }))));
  await renderScreen(<RhythmScreen />);
  expect(screen.queryByLabelText('Loading your rhythm')).toBeNull();
  expect(await screen.findByLabelText('Loading your rhythm', {}, { timeout: 2000 })).toBeTruthy();
  await act(async () => answer(thisMonth()));
  expect(await screen.findByText(LOGGED)).toBeTruthy();
  expect(screen.queryByLabelText('Loading your rhythm')).toBeNull();
});

it('a failed load says the entries are safe, and Try again reads again (RH-Error)', async () => {
  const call = serve(() => Promise.reject(new ApiError(500, 'INTERNAL_ERROR', 'boom')));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('Couldn’t load these dates', {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.getByText('Your entries are safe. This is only about showing them here.')).toBeTruthy();
  expect(screen.getByText('Nothing to show right now')).toBeTruthy();
  call.mockImplementation(async (s, e) => ({ ...thisMonth(), startDate: s, endDate: e }));
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(LOGGED)).toBeTruthy();
});

it('says the totals add this device’s unsent entries once they’re sent; the calendar shows them now', async () => {
  serve((s, e) => ({ ...emptyInsights(s, e), days: [{ date: monthFirst, areas: ['quran'], prayers: 0, quranVerses: 5, tasksDone: 0 }], quran: { ...emptyInsights(s, e).quran, verses: 5, days: 1 } }));
  const ownerId = useAuthStore.getState().user!.id;
  const queued = { id: 'q1', ownerId, kind: 'k', idempotencyKey: 'i', vars: {}, clientId: 'c', method: 'POST', path: '/tracking/dhikr', body: { date: today, count: 33 } } as unknown as QueuedMutation;
  jest.spyOn(outbox, 'entries', 'get').mockReturnValue([queued]);
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText(today === monthFirst ? 'You logged something on 1 day.' : 'You logged something on 2 days.')).toBeTruthy();
  expect(screen.getByText('Entries still on this device show on the calendar and in Days logged now. The other totals add them once they’re sent.')).toBeTruthy();
});

it('an entry sent but not yet read back stays on the calendar without the unsent note (rereview F2)', async () => {
  serve((s, e) => ({ ...emptyInsights(s, e), days: [{ date: monthFirst, areas: ['quran'], prayers: 0, quranVerses: 5, tasksDone: 0 }], quran: { ...emptyInsights(s, e).quran, verses: 5, days: 1 } }));
  const ownerId = useAuthStore.getState().user!.id;
  const queued = { id: 'q1', ownerId, kind: 'k', idempotencyKey: 'i', vars: {}, clientId: 'c', method: 'POST', path: '/tracking/dhikr', body: { date: today, count: 33 } } as unknown as QueuedMutation;
  const entries = jest.spyOn(outbox, 'entries', 'get').mockReturnValue([queued]);
  await renderScreen(<RhythmScreen />);
  const both = today === monthFirst ? 'You logged something on 1 day.' : 'You logged something on 2 days.';
  expect(await screen.findByText(both)).toBeTruthy();
  expect(screen.getByText(/^Entries still on this device/)).toBeTruthy();
  // Sent: it leaves the queue, and the answer on screen was asked for before that
  entries.mockReturnValue([]);
  await act(async () => Reflect.apply(Reflect.get(outbox, 'emit') as never, outbox, [{ type: 'sent', entry: queued, data: {}, existing: false }]));
  expect(screen.getByText(both)).toBeTruthy();
  expect(screen.queryByText(/^Entries still on this device/)).toBeNull();
});

it('a server still waking is not an error', async () => {
  serve(() => Promise.reject(new ApiError(503, 'SERVER_WAKING', 'waking')));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('Still waking things up', {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.queryByText('Couldn’t load these dates')).toBeNull();
  // flows/00: nothing to keep, so the empty state sits under the note, without "shorter range"
  expect(screen.getByText('Nothing to show right now')).toBeTruthy();
  expect(screen.getByText('Try again in a moment.')).toBeTruthy();
});

it('a load that couldn’t reach the server says so, under the same title', async () => {
  serve(() => Promise.reject(new ApiError(0, 'NETWORK_ERROR', 'Network Error')));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('Couldn’t load these dates', {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.getByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
  expect(screen.getByText('Try again once you’re back online.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('offline, shows what this device last read, with the offline note (RH-Offline)', async () => {
  serve();
  const first = await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await first.unmount();
  queryClient.clear();
  await act(async () => markUnreachable());
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('You’re offline')).toBeTruthy();
  expect(screen.getByText(/Showing what’s on this device/)).toBeTruthy();
  expect(screen.getByText(LOGGED)).toBeTruthy();
  // Back online: the range is read again and the note goes
  await act(async () => markReachable());
  await waitFor(() => expect(screen.queryByText('You’re offline')).toBeNull());
  await settle();
});

it('offline with nothing on the device for these dates says so', async () => {
  const call = serve();
  await act(async () => markUnreachable());
  try {
    await renderScreen(<RhythmScreen />);
    expect(await screen.findByText(/haven’t been opened on this device yet/)).toBeTruthy();
    expect(screen.getByText('Nothing to show right now')).toBeTruthy();
    expect(call).not.toHaveBeenCalled();
  } finally {
    await act(async () => markReachable());
  }
  // Back online, the paused read goes out
  expect(await screen.findByText(LOGGED)).toBeTruthy();
  await settle();
});

it('another account’s copy on this device is never shown', async () => {
  serve();
  const first = await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await first.unmount();
  queryClient.clear();
  signIn({ id: 'someone-else', timezone: 'UTC' } as never);
  await act(async () => markUnreachable());
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText(/haven’t been opened on this device yet/)).toBeTruthy();
  await act(async () => markReachable());
  expect(await screen.findByText(LOGGED)).toBeTruthy();
  await settle();
});
