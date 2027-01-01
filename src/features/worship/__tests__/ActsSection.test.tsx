import '@/features/shared/__testutils__/mid-month';
import 'react-native-gesture-handler/jestSetup';
import { rhythmApi } from '@/api/rhythm';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { worshipApi, type FastingLog, type ListParams } from '@/api/worship';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { readAndKeep } from '../deviceCopy';
import { today } from '@/features/shared/dates';
import * as dayOne from '@/features/shared/dayOne';
import { OLD_LOG_CLEAR_NOTE } from '@/features/shared/FormParts';
import { ActsSection } from '../ui/ActsSection';
import { clearCache, page, renderSection } from '../__testutils__/render';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

/** The mocked TextInput's focus(), shared by every input under Jest. */
const nativeFocus = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default.focus as jest.Mock;

const fastTypes = [
  { id: 'mt', name: 'Monday or Thursday', isDefault: true },
  { id: 'mu', name: 'Making up a Ramadan fast', isDefault: true },
];
const givingTypes = [
  { id: 'sd', name: 'Sadaqah', isDefault: true },
  { id: 'tg', name: 'Time given', isDefault: true },
];
const t = today();

/** Answers GET /tracking/fasting from a list of logs, filtered by the asked range. */
function serve(logs: FastingLog[]) {
  return async (p: ListParams) => {
    const inRange = logs.filter((l) => (!p.startDate || l.date >= p.startDate) && (!p.endDate || l.date <= p.endDate));
    return { ...page(p.limit === 1 ? inRange.slice(0, 1) : inRange), total: inRange.length };
  };
}

beforeEach(() => {
  jest.spyOn(rhythmApi, 'firstDay').mockResolvedValue({ date: null });
  jest.spyOn(worshipApi, 'fastingTypes').mockResolvedValue(fastTypes);
  jest.spyOn(worshipApi, 'charityTypes').mockResolvedValue(givingTypes);
  jest.spyOn(worshipApi, 'charityLogs').mockResolvedValue(page([]));
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

it('shows the empty state with one action, and logs a fast for today with Undo', async () => {
  jest.spyOn(worshipApi, 'fastingLogs').mockImplementation(serve([]));
  await renderSection(<ActsSection kind="fasting" />);
  expect(await screen.findByText('No fasts here yet')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Log a fast' }));
  expect(screen.getByRole('togglebutton', { name: 'Monday or Thursday' }).props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(screen.getByRole('button', { name: 'Save fast' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/fasting', body: { fastingTypeId: 'mt', date: t } });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Fast logged for today', action: 'Undo' });
  expect(await screen.findByText('Fasts in December'.replace('December', new Date().toLocaleString('en-GB', { month: 'long' })))).toBeTruthy();
  expect(screen.getByText('This week')).toBeTruthy();
});

it('counts this month and this year, and lists by week and month', async () => {
  jest.spyOn(worshipApi, 'fastingLogs').mockImplementation(
    serve([{ id: 'a', fastingTypeId: 'mt', fastingType: fastTypes[0], date: t }])
  );
  await renderSection(<ActsSection kind="fasting" />);
  expect(await screen.findByText('This week')).toBeTruthy();
  expect(screen.getByText('Fasts this year')).toBeTruthy();
  expect(screen.getAllByText('1').length).toBe(2);
});

it('warns gently about a fast already on that day, opens it, and clears it with Undo', async () => {
  jest.spyOn(worshipApi, 'fastingLogs').mockImplementation(
    serve([{ id: 'a', fastingTypeId: 'mt', fastingType: fastTypes[0], date: t }])
  );
  await renderSection(<ActsSection kind="fasting" />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Log a fast' }));
  expect(await screen.findByText('There’s already a fast on this day')).toBeTruthy();
  expect(screen.getByText('You logged Monday or Thursday for today. Open it to change it, or log a second fast if you meant to.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Open that one' }));
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/tracking/fasting/a' });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Fast cleared', action: 'Undo' });
});

it('lets a second fast be logged on the same day', async () => {
  jest.spyOn(worshipApi, 'fastingLogs').mockImplementation(
    serve([{ id: 'a', fastingTypeId: 'mt', fastingType: fastTypes[0], date: t }])
  );
  await renderSection(<ActsSection kind="fasting" />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Log a fast' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Log another' }));
  expect(screen.getByLabelText('Note')).toBeTruthy();
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Making up a Ramadan fast' }));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'Long day');
  await fireEvent.press(screen.getByRole('button', { name: 'Save fast' }));
  expect(outbox.entries[0]).toMatchObject({ body: { fastingTypeId: 'mu', date: t, notes: 'Long day' } });
});

it('keeps Save enabled with a note too long, but sends nothing until it’s cut (GR-Study-note-error, every note)', async () => {
  jest.spyOn(worshipApi, 'fastingLogs').mockImplementation(serve([]));
  await renderSection(<ActsSection kind="fasting" startLogging />);
  await fireEvent.press(await screen.findByRole('togglebutton', { name: 'Making up a Ramadan fast' }));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(513));
  expect(screen.getByText('Notes can be up to 500 characters. This one is 513.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save fast' })).not.toBeDisabled();
  nativeFocus.mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Save fast' }));
  expect(outbox.pendingCount).toBe(0);
  expect(nativeFocus).toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(500));
  expect(screen.queryByText(/Notes can be up to/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Save fast' }));
  expect(outbox.entries[0]).toMatchObject({ body: { fastingTypeId: 'mu', notes: 'x'.repeat(500) } });
});

it('shows giving with its privacy line and no amount', async () => {
  jest.spyOn(worshipApi, 'charityLogs').mockResolvedValue(page([{ id: 'g', charityTypeId: 'sd', charityType: givingTypes[0], date: t }]));
  await renderSection(<ActsSection kind="charity" />);
  expect(await screen.findByText('Only you can see this. There’s no amount to enter. What you gave stays between you and Allah.')).toBeTruthy();
  expect(screen.getByText('Given this year')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /Sadaqah/ }));
  expect(screen.getByText(/^Sadaqah, /)).toBeTruthy();
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Time given' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  // The day didn't change, so it isn't sent (an older log's day would be refused: review-m3b note 2)
  expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/charity/g' });
  expect(outbox.entries[0].body).toEqual({ charityTypeId: 'tg', notes: null });
});

it('shows the giving empty state', async () => {
  await renderSection(<ActsSection kind="charity" />);
  expect(await screen.findByText('Nothing logged yet')).toBeTruthy();
  expect(screen.getByText('Sadaqah, zakat, time or a kind word. Log what you gave, without amounts. Only you can see it.')).toBeTruthy();
});

it('opens the log sheet straight away when asked (Today’s Fast tile)', async () => {
  jest.spyOn(worshipApi, 'fastingLogs').mockImplementation(serve([]));
  const onStarted = jest.fn();
  await renderSection(<ActsSection kind="fasting" startLogging onStarted={onStarted} />);
  expect(await screen.findByRole('button', { name: 'Save fast' })).toBeTruthy();
  await waitFor(() => expect(onStarted).toHaveBeenCalled());
});

it('offline on a cold start: says so, and still logs with the types kept on the device (review-m3 note 1)', async () => {
  jest.spyOn(worshipApi, 'fastingLogs').mockImplementation(serve([]));
  await readAndKeep('fasting-types', 'account', async () => fastTypes);
  markUnreachable();
  await renderSection(<ActsSection kind="fasting" />);
  expect(await screen.findByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
  expect(screen.queryByText('Loading')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Log a fast' }));
  expect(screen.getByRole('togglebutton', { name: 'Monday or Thursday' }).props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(screen.getByRole('button', { name: 'Save fast' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/fasting', body: { fastingTypeId: 'mt', date: t } });
  expect(worshipApi.fastingLogs).not.toHaveBeenCalled();
});

it('clearing a log more than a year old says it is for good and offers no Undo (review-m3b note 2)', async () => {
  jest.spyOn(dayOne, 'canLogOn').mockReturnValue(false);
  jest.spyOn(worshipApi, 'charityLogs').mockResolvedValue(page([{ id: 'g', charityTypeId: 'sd', charityType: givingTypes[0], date: t }]));
  await renderSection(<ActsSection kind="charity" />);
  await fireEvent.press(await screen.findByRole('button', { name: /Sadaqah/ }));
  expect(screen.getByText(OLD_LOG_CLEAR_NOTE)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/tracking/charity/g' });
  expect(useToastStore.getState().current?.action).toBeUndefined();
});
