import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ApiError } from '@/api/errors';
import { rhythmApi, type RangeInsights } from '@/api/rhythm';
import { markReachable, markUnreachable } from '@/sync/connection';
import { localDay } from '@/features/today/date';
import { renderScreen, resetScreenState, signIn } from '@/features/today/test-utils';
import RhythmReport from '@/app/(app)/rhythm/[report]';
import { monthStart, rangeWords } from '../dates';
import { __resetRhythmCopiesForTests } from '../queries';
import { ReportScreen } from '../ui/ReportScreen';
import { decemberInsights, emptyInsights } from '../__testutils__/insights';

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

/** The fixtures are December 2026: fix the date (timers stay real) so "ended" and the month's range don't drift with the real clock. */
function pinClock() {
  jest.useFakeTimers({
    now: new Date('2026-12-19T12:00:00Z'),
    doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'hrtime', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback'],
  });
}
pinClock();
const today = localDay();
const from = monthStart(today);
const words = rangeWords(from, today, today);
const month = words; // e.g. "1 to 19 December"

function serve(answer: (start: string, end: string) => RangeInsights | Promise<RangeInsights> = (s, e) => ({ ...decemberInsights(), startDate: s, endDate: e })) {
  return jest.spyOn(rhythmApi, 'insights').mockImplementation(async (s, e) => answer(s, e));
}

beforeEach(() => {
  pinClock();
  __resetRhythmCopiesForTests();
  signIn({ timezone: 'UTC', createdAt: '2025-01-01T09:00:00.000Z' });
});
afterEach(() => {
  resetScreenState();
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const open = (report: 'prayer' | 'quran' | 'worship' | 'growth' | 'health' | 'tasks') =>
  renderScreen(<ReportScreen report={report} period="month" from={from} to={today} />);

it('prayer: totals, each prayer, how, where, presence and other prayers (RH-Report-prayer)', async () => {
  const call = serve();
  await open('prayer');
  expect(await screen.findByText('Each prayer')).toBeTruthy();
  expect(call).toHaveBeenCalledWith(from, today, today);
  expect(screen.getByRole('header', { name: 'Prayer' })).toBeTruthy();
  expect(screen.getByText(month)).toBeTruthy();
  expect(screen.getByText('Prayers logged')).toBeTruthy();
  expect(screen.getByLabelText('Dhuhr, 13')).toBeTruthy();
  expect(screen.getByLabelText('Prayed later, 7')).toBeTruthy();
  expect(screen.getByLabelText('At the masjid, 18')).toBeTruthy();
  expect(screen.getByText('Your own rating, 5 is most present')).toBeTruthy();
  expect(screen.getByText('9 nights')).toBeTruthy();
  expect(screen.getByText('This shows what you logged. Days with nothing logged aren’t counted against anything.')).toBeTruthy();
  expect(screen.queryByText(/missed/i)).toBeNull();
});

it('Quran: by week and surah (RH-Report-quran)', async () => {
  serve();
  await open('quran');
  expect(await screen.findByText('By week')).toBeTruthy();
  expect(screen.getByText('How you spent the time')).toBeTruthy();
  expect(screen.getByLabelText('Reading, 357')).toBeTruthy();
  expect(screen.getByText('Surahs you spent time with')).toBeTruthy();
  expect(screen.getByText('230 verses')).toBeTruthy();
});

it('dhikr, fasts and giving (RH-Report-worship)', async () => {
  serve();
  await open('worship');
  expect(await screen.findByText('Dhikr counted')).toBeTruthy();
  expect(screen.getByText('2,450')).toBeTruthy();
  expect(screen.getByLabelText('Istighfar, 1,200')).toBeTruthy();
  expect(screen.getByText('Making up a Ramadan fast')).toBeTruthy();
  expect(screen.getByText('Amounts are never asked for or shown.')).toBeTruthy();
});

it('study and skills, each skill opening its own page unless archived (RH-Report-growth)', async () => {
  serve();
  await open('growth');
  expect(await screen.findByText('Time by subject')).toBeTruthy();
  expect(screen.getByText('11 hr')).toBeTruthy();
  expect(screen.getByText('Finding my feet to Comfortable · 3 of 8 topics')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /Arabic language/ }));
  expect(router.push).toHaveBeenCalledWith('/growth/skill/ar');
  // An archived skill is listed for its entry but isn't a link to a page that can't show it
  expect(screen.getByText('Swimming')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Swimming/ })).toBeNull();
});

it('health (RH-Report-health)', async () => {
  serve();
  await open('health');
  expect(await screen.findByText('How you slept')).toBeTruthy();
  expect(screen.getByText('Usually about 6 hours')).toBeTruthy();
  expect(screen.getByLabelText('Walking, 7 hr')).toBeTruthy();
  expect(screen.getByText('Sunnah foods')).toBeTruthy();
  expect(screen.getByText('2 times')).toBeTruthy();
  expect(screen.getByText('The app counts no calories and sets no targets, by design.')).toBeTruthy();
});

it('intentions and tasks: done tasks only (RH-Report-tasks)', async () => {
  serve();
  await open('tasks');
  expect(await screen.findByText('Intentions held')).toBeTruthy();
  expect(screen.getAllByText(/Be gentle at home/)).toHaveLength(2);
  expect(screen.getAllByText(/· ended$/).length).toBe(2);
  expect(screen.queryByText('To do')).toBeNull();
  expect(screen.queryByText('Doing')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /Guard my tongue/ }));
  expect(router.push).toHaveBeenCalledWith('/plan/tasks?intention=tongue');
});

it('a quiet range says so', async () => {
  serve((s, e) => emptyInsights(s, e));
  await open('quran');
  expect(await screen.findByText('Nothing logged on these dates')).toBeTruthy();
  expect(screen.queryByText('By week')).toBeNull();
});

it('Change opens the dates sheet and shows the report for the new dates', async () => {
  serve();
  await open('prayer');
  await screen.findByText('Each prayer');
  await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
  await fireEvent.press(await screen.findByRole('radio', { name: /Last 30 days/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show these dates' }));
  await waitFor(() => expect(router.setParams).toHaveBeenCalledWith(expect.objectContaining({ period: 'custom', to: today })));
});

it('Back goes to Rhythm', async () => {
  serve();
  await open('prayer');
  await screen.findByText('Each prayer');
  await fireEvent.press(screen.getByRole('button', { name: 'Back to Rhythm' }));
  expect(router.back).toHaveBeenCalled();
});

it('a failed load: the entries are safe', async () => {
  serve(() => Promise.reject(new ApiError(500, 'INTERNAL_ERROR', 'boom')));
  await open('health');
  expect(await screen.findByText('Couldn’t load these dates', {}, { timeout: 4000 })).toBeTruthy();
});

it('offline with nothing on this device says so, then loads once back', async () => {
  serve();
  await act(async () => markUnreachable());
  await open('health');
  expect(await screen.findByText(/haven’t been opened on this device yet/)).toBeTruthy();
  await act(async () => markReachable());
  expect(await screen.findByText('How you slept')).toBeTruthy();
});

describe('the route', () => {
  it('opens a report for good dates', async () => {
    serve();
    mockParams.current = { report: 'quran', period: 'month', from, to: today };
    await renderScreen(<RhythmReport />);
    expect(await screen.findByText('By week')).toBeTruthy();
    expect(screen.getByText(month)).toBeTruthy();
  });

  it('falls back to this month for dates it can’t read', async () => {
    const call = serve();
    mockParams.current = { report: 'quran', from: '2026-02-30', to: 'soon' };
    await renderScreen(<RhythmReport />);
    expect(await screen.findByText('By week')).toBeTruthy();
    expect(call).toHaveBeenCalledWith(from, today, today);
  });

  it('sends an unknown report back to Rhythm', async () => {
    mockParams.current = { report: 'streaks' };
    await renderScreen(<RhythmReport />);
    expect(screen.getByText('Redirect to /rhythm')).toBeTruthy();
  });
});
