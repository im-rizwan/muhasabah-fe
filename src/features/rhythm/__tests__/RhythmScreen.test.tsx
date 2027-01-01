import { midMonth } from '@/features/shared/__testutils__/mid-month';
import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ApiError } from '@/api/errors';
import { queryClient } from '@/api/query-client';
import { rhythmApi, type RangeInsights } from '@/api/rhythm';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import type { QueuedMutation } from '@/sync/types';
import { localDay } from '@/features/today/date';
import { renderScreen, resetScreenState, signIn } from '@/features/today/test-utils';
import { routineApi, type Goal, type RoutineItem } from '@/api/routine';
import { addDays, addMonths, longDay, monthName, monthStart, monthTitle, rangeLength, rangeWords, weekStart } from '../dates';
import { __resetRhythmCopiesForTests } from '../queries';
import * as show from '../show';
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
const passed = rangeLength(monthFirst, today);
const DAYS = passed === 1 ? 'day' : 'days';
const LOGGED = `You logged something on ${kept} of ${passed} ${DAYS}.`;
const EMPTY_WORDS = 'Nothing logged on these dates.';

function serve(answer: (start: string, end: string) => RangeInsights | Promise<RangeInsights> = (s, e) => ({ ...thisMonth(), startDate: s, endDate: e })) {
  return jest.spyOn(rhythmApi, 'insights').mockImplementation(async (s, e) => answer(s, e));
}

beforeEach(() => {
  __resetRhythmCopiesForTests();
  jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: '2025-01-01' });
  jest.spyOn(routineApi, 'items').mockResolvedValue([]);
  jest.spyOn(routineApi, 'goals').mockResolvedValue([]);
  signIn({ timezone: 'UTC', createdAt: '2025-01-01T09:00:00.000Z' });
});
afterEach(() => {
  resetScreenState();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const item = (id: string, name: string, over: Partial<RoutineItem> = {}): RoutineItem => ({
  id,
  kind: 'QURAN',
  name,
  refId: null,
  part: 'ANY',
  sortOrder: 0,
  archivedAt: null,
  createdAt: '2025-01-01T00:00:00.000Z',
  spans: [{ id: `${id}-s`, startDate: '2025-01-01', endDate: null, unit: 'PAGES', target: 2, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [] }] as unknown as RoutineItem['spans'],
  ...over,
});

it('opens on this month: a sentence, the calendar, the numbers beside last month, and each area', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText(LOGGED)).toBeTruthy();
  const before = monthStart(addDays(monthFirst, -1));
  expect(call).toHaveBeenCalledWith(monthFirst, today, today);
  await waitFor(() => expect(call).toHaveBeenCalledWith(before, addDays(monthFirst, -1), today));
  expect(call).toHaveBeenCalledTimes(2);
  expect(screen.getByText(monthTitle(today))).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Later' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Earlier' })).not.toBeDisabled();
  expect(screen.getByText('Days you logged')).toBeTruthy();
  // The month before is given plainly beside each number, never as a rise or a fall
  expect((await screen.findAllByText(new RegExp(`^61 in ${monthName(before)}`))).length).toBe(1);
  expect(screen.getByText('61 prayers · 18 at the masjid')).toBeTruthy();
  expect(screen.getByText('2,450 counted')).toBeTruthy();
  // Each passed day is a button named for screen readers, and opens; today's page is Today
  await fireEvent.press(screen.getByRole('button', { name: `${longDay(today, today)}: a light day` }));
  expect(router.push).toHaveBeenCalledWith('/today');
});

it('steps back a month and forward again, reading each month once', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('button', { name: 'Earlier' }));
  const before = monthStart(addDays(monthFirst, -1));
  expect(await screen.findByText(monthTitle(before), { exact: true }, { timeout: 2000 })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Later' })).not.toBeDisabled();
  const twoBack = monthStart(addDays(before, -1));
  await waitFor(() => expect(call).toHaveBeenCalledWith(twoBack, addDays(before, -1), today));
  await fireEvent.press(screen.getByRole('button', { name: 'Later' }));
  expect(await screen.findByText(LOGGED)).toBeTruthy();
  // This month, the one before (already read to sit beside it) and the one before that
  expect(call).toHaveBeenCalledTimes(3);
});

it('shows one area or several together, and everything again', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Choose what to show' }));
  await fireEvent.press(await screen.findByRole('togglebutton', { name: 'Prayer' }, { timeout: 2000 }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show these' }));
  expect(await screen.findByText(new RegExp(`^Prayer logged on \\d+ of ${passed} ${DAYS}\\.$`))).toBeTruthy();
  expect(screen.getByText('Days with all five')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Prayer report/ }));
  expect(router.push).toHaveBeenCalledWith(`/rhythm/prayer?period=month&from=${monthFirst}&to=${today}`);
  expect(screen.getByRole('button', { name: `${longDay(today, today)}, Prayer: 2 prayers` })).toBeTruthy();

  await fireEvent.press(await screen.findByRole('togglebutton', { name: 'Prayer. Change what to show' }));
  await fireEvent.press(await screen.findByRole('togglebutton', { name: 'Quran' }, { timeout: 2000 }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show these' }));
  expect(await screen.findByText(/^At least one of these on/)).toBeTruthy();
  expect(screen.getByText('Days with both')).toBeTruthy();
  expect(screen.getByText('One by one')).toBeTruthy();
  expect(screen.getByRole('button', { name: `${longDay(today, today)}, Prayer and Quran: Prayer and Quran` })).toBeTruthy();

  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Everything' }));
  expect(await screen.findByText(LOGGED)).toBeTruthy();
});

it('an area’s row shows it on its own', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('button', { name: /^Dhikr, \d+ days?, 2,450 counted$/ }));
  expect(await screen.findByText(/^Dhikr logged on/)).toBeTruthy();
});

it('a week shows each area by day, beside the week before', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Week' }));
  const start = weekStart(today);
  const words = rangeWords(start, addDays(start, 6), today);
  expect(await screen.findByText(words)).toBeTruthy();
  expect(await screen.findByLabelText(`Day by day, ${words}`)).toBeTruthy();
  expect(call).toHaveBeenCalledWith(start, today, today);
  expect(screen.getByRole('button', { name: `${longDay(today, today)}, Quran: logged` })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Earlier' }));
  expect((await screen.findAllByText(/the week before$/)).length).toBeGreaterThan(0);
});

it('a year is twelve months, each a press away, and the years before it too', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Year' }));
  const year = today.slice(0, 4);
  expect(await screen.findByText(year)).toBeTruthy();
  await waitFor(() => expect(call).toHaveBeenCalledWith(`${year}-01-01`, today, today));
  expect(await screen.findByText('Press a month to open it')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: `${monthTitle(today)}: ${kept} ${kept === 1 ? 'day' : 'days'}` }));
  expect(await screen.findByText(monthTitle(today))).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Month', checked: true })).toBeTruthy();
});

it('says what to do next from the routine, and does it from here', async () => {
  // The middle of a month, so there are days enough to tell
  jest.useFakeTimers({ now: new Date(2026, 11, 14, 12), advanceTimers: true, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
  const now = '2026-12-14';
  const days = Array.from({ length: 10 }, (_, i) => addDays(now, -i));
  jest.spyOn(routineApi, 'items').mockResolvedValue([item('r1', 'Read')]);
  serve((s, e) => ({
    ...emptyInsights(s, e),
    days: [{ date: now, areas: ['quran'], prayers: 0, quranVerses: 0, tasksDone: 0, routinePlanned: 14, routineKept: 2 }],
    routine: { planned: 14, kept: 2, items: [{ id: 'r1', name: 'Read', kind: 'QURAN', unit: 'PAGES', planned: 14, kept: 2, amount: 4, keptDays: days.slice(0, 2), partDays: [] }] },
  }));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('Make “Read” lighter')).toBeTruthy();
  expect(screen.getByText('Done on 2 of 14 days. 1 page instead of 2 pages may be easier to keep.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Make “Read” lighter/ }));
  expect(await screen.findByText('Save changes', {}, { timeout: 2000 })).toBeTruthy();
  midMonth();
});

it('lists the milestones reached in the range', async () => {
  const goal: Goal = {
    id: 'g1', kind: 'REACH', title: 'Read 100 pages', itemId: null, unit: 'PAGES', target: 100, startDate: '2025-01-01', endDate: null, endedOn: null, steps: [], createdAt: '2025-01-01T00:00:00.000Z',
    value: 55, reachedOn: null,
    milestones: [{ at: 25, title: null, reachedOn: '2025-01-05' }, { at: 50, title: null, reachedOn: today }, { at: 75, title: null, reachedOn: null }, { at: 100, title: null, reachedOn: null }],
  };
  jest.spyOn(routineApi, 'goals').mockResolvedValue([goal]);
  serve();
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText('Reached')).toBeTruthy();
  expect(screen.getByText('Halfway')).toBeTruthy();
  expect(screen.queryByText('A quarter of the way')).toBeNull();
});

it('Dates opens the sheet and shows the dates chosen', async () => {
  const call = serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Dates' }));
  expect(await screen.findByRole('header', { name: 'Choose the dates' }, { timeout: 2000 })).toBeTruthy();
  expect(screen.getByText(/^Ramadan \d{4}$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: /Last 30 days/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show these dates' }));
  await waitFor(() => expect(call).toHaveBeenCalledWith(addDays(today, -29), today, today));
  await waitFor(() => expect(screen.queryByText('Show these dates')).toBeNull(), { timeout: 2000 });
  expect(await screen.findByRole('button', { name: 'Change' })).toBeTruthy();
});

it('Cancel on a first custom choice goes back to the period before', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('radio', { name: 'Dates' }));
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
  await fireEvent.press(screen.getByRole('radio', { name: 'Dates' }));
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
  await fireEvent.press(screen.getByRole('button', { name: /^Choose \w+day / }));
  // To: the day before
  await fireEvent.press(await screen.findByRole('combobox', { name: 'To' }, { timeout: 2000 }));
  const yesterday = addDays(today, -1);
  if (yesterday.slice(0, 7) !== today.slice(0, 7)) await fireEvent.press(screen.getByRole('button', { name: monthTitle(yesterday).split(' ')[0] }));
  await fireEvent.press(await screen.findByRole('button', { name: `${Number(yesterday.slice(8))} ${monthTitle(yesterday).split(' ')[0]}` }));
  await fireEvent.press(screen.getByRole('button', { name: /^Choose \w+day / }));
  expect(await screen.findByText('The end date is before the start date. Choose a later one.', {}, { timeout: 2000 })).toBeTruthy();
});

it('how the shades work (RH-Shades)', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  await fireEvent.press(screen.getByRole('link', { name: 'How the shades work' }));
  expect(await screen.findByText(/It isn’t a score, and a quiet day is just a quiet day\./)).toBeTruthy();
  expect(screen.getByLabelText('A deeply present day: 7 areas or more')).toBeTruthy();
  expect(screen.getByText('Outlined squares are days still ahead.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
});

it('opening a sheet doesn’t draw and name every square again', async () => {
  serve();
  await renderScreen(<RhythmScreen />);
  await screen.findByText(LOGGED);
  const naming = jest.spyOn(show, 'nameDay');
  await fireEvent.press(screen.getByRole('link', { name: 'How the shades work' }));
  expect(await screen.findByText('Outlined squares are days still ahead.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
  expect(naming).not.toHaveBeenCalled();
});

it('a new account with nothing logged: nothing to look back on yet, and Go to Today (RH-Empty)', async () => {
  signIn({ timezone: 'UTC', createdAt: `${today}T08:00:00.000Z` });
  jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null });
  serve((s, e) => emptyInsights(s, e));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText(/can be day one|is day one/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Earlier' })).toBeDisabled();
  expect(screen.queryByText('Everything')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Go to Today' }));
  expect(router.navigate).toHaveBeenCalledWith('/today');
});

it('an older account with a quiet month keeps the calendar and leaves the totals out', async () => {
  serve((s, e) => emptyInsights(s, e));
  await renderScreen(<RhythmScreen />);
  expect(await screen.findByText(EMPTY_WORDS)).toBeTruthy();
  expect(screen.queryByText(/can be day one|is day one/)).toBeNull();
  expect(screen.queryByText('Area by area')).toBeNull();
});

it('loading shows quiet blocks after 400 ms (RH-Loading)', async () => {
  // The month before is asked for too, so every wait is answered
  const waiting: (() => void)[] = [];
  serve((s, e) => new Promise((resolve) => waiting.push(() => resolve({ ...thisMonth(), startDate: s, endDate: e }))));
  await renderScreen(<RhythmScreen />);
  expect(screen.queryByLabelText('Loading your rhythm')).toBeNull();
  expect(await screen.findByLabelText('Loading your rhythm', {}, { timeout: 2000 })).toBeTruthy();
  await act(async () => waiting.forEach((answer) => answer()));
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
  expect(await screen.findByText(`You logged something on ${today === monthFirst ? 1 : 2} of ${passed} ${DAYS}.`)).toBeTruthy();
  expect(screen.getByText('Entries still on this device show on the calendar now. The other numbers add them once they’re sent.')).toBeTruthy();
});

it('an entry sent but not yet read back stays on the calendar without the unsent note (rereview F2)', async () => {
  serve((s, e) => ({ ...emptyInsights(s, e), days: [{ date: monthFirst, areas: ['quran'], prayers: 0, quranVerses: 5, tasksDone: 0 }], quran: { ...emptyInsights(s, e).quran, verses: 5, days: 1 } }));
  const ownerId = useAuthStore.getState().user!.id;
  const queued = { id: 'q1', ownerId, kind: 'k', idempotencyKey: 'i', vars: {}, clientId: 'c', method: 'POST', path: '/tracking/dhikr', body: { date: today, count: 33 } } as unknown as QueuedMutation;
  const entries = jest.spyOn(outbox, 'entries', 'get').mockReturnValue([queued]);
  await renderScreen(<RhythmScreen />);
  const both = `You logged something on ${today === monthFirst ? 1 : 2} of ${passed} ${DAYS}.`;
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
