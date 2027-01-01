import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '@/api/errors';
import { growthApi, type FitnessLog, type SleepLog } from '@/api/growth';
import { useToastStore } from '@/components/ui/Toast';
import { outbox } from '@/sync';
import { markReachable } from '@/sync/connection';
import { longDay, monthName, monthOf, shiftDay, shiftMonth, today } from '@/features/shared/dates';
import { toIso } from '../health/logic';
import { HealthSection } from '../health/ui/HealthSection';
import { clearCache, page, renderSection } from '../__testutils__/render';

jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const t = today();
const yesterday = shiftDay(t, -1);
const at = (day: string) => `${day}T00:00:00.000Z`;
const activities = [
  { id: 'w', name: 'Walking', isDefault: true },
  { id: 'f', name: 'Football', isDefault: true },
];
const foods = [
  { id: 'd', name: 'Dates', isDefault: true },
  { id: 'h', name: 'Honey', isDefault: true },
];
const practices = [
  { id: 'p1', name: 'Miswak', isDefault: true },
  { id: 'p2', name: 'Clipping nails', isDefault: true },
];
const intensities = [
  { id: 'i1', name: 'LOW', label: 'Low', sortOrder: 1 },
  { id: 'i2', name: 'MEDIUM', label: 'Medium', sortOrder: 2 },
  { id: 'i3', name: 'HIGH', label: 'High', sortOrder: 3 },
];

function serve({ sleep = [], fitness = [] }: { sleep?: SleepLog[]; fitness?: FitnessLog[] } = {}) {
  jest.spyOn(growthApi, 'sleepLogs').mockResolvedValue(page(sleep));
  jest.spyOn(growthApi, 'fitnessLogs').mockResolvedValue(page(fitness));
  jest.spyOn(growthApi, 'nutritionLogs').mockResolvedValue(page([]));
  jest.spyOn(growthApi, 'fitrahLogs').mockResolvedValue(page([]));
}

/** Always the same day's noon: in the small hours a new night isn't last night's yet. Only Date is faked. */
beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(new Date().setHours(12, 0, 0, 0)),
    advanceTimers: true,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.spyOn(growthApi, 'fitnessActivities').mockResolvedValue(activities);
  jest.spyOn(growthApi, 'nutritionFoods').mockResolvedValue(foods);
  jest.spyOn(growthApi, 'fitrahPractices').mockResolvedValue(practices);
  jest.spyOn(growthApi, 'fitnessIntensities').mockResolvedValue(intensities);
});
afterEach(() => {
  clearCache();
  outbox.clear();
  markReachable();
  useToastStore.setState({ current: null });
  jest.restoreAllMocks();
});

const night: SleepLog = {
  id: 's',
  bedtime: toIso({ day: yesterday, time: '23:10' }),
  wakeupTime: toIso({ day: t, time: '05:20' }),
  sleepQuality: 4,
  date: at(t),
};
const walk: FitnessLog = {
  id: 'm',
  fitnessActivityId: 'w',
  fitnessActivity: activities[0],
  fitnessIntensityId: 'i2',
  fitnessIntensity: intensities[1],
  quantity: 30,
  quantityUnit: 'minutes',
  date: at(t),
};

it('shows the empty state with the four tiles, and logs last night’s sleep', async () => {
  serve();
  await renderSection(<HealthSection />);
  expect(await screen.findByText('Nothing logged yet')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Sleep' }));
  expect(screen.getByText('Last night’s sleep')).toBeTruthy();
  expect(screen.getByText('7 hr of sleep')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: '4' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.entries[0]).toMatchObject({
    method: 'POST',
    path: '/tracking/sleep',
    body: { bedtime: toIso({ day: yesterday, time: '22:30' }), wakeupTime: toIso({ day: t, time: '05:30' }), sleepQuality: 4, date: t },
  });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Sleep logged for last night', action: 'Undo' });
  expect(await screen.findByText('7 hr · 10:30 PM to 5:30 AM · Rested')).toBeTruthy();
  expect(screen.getByText('Nights logged')).toBeTruthy();
});

it('lists one row per thing logged, with time moved and nights logged', async () => {
  serve({ sleep: [night], fitness: [walk] });
  jest.spyOn(growthApi, 'sleepLogs').mockResolvedValue({ ...page([night]), total: 14 });
  await renderSection(<HealthSection />);
  expect(await screen.findByText('6 hr 10 min · 11:10 PM to 5:20 AM · Rested')).toBeTruthy();
  expect(screen.getByText('30 minutes · Moderate')).toBeTruthy();
  expect(screen.getByText('30 min')).toBeTruthy();
  expect(await screen.findByText('14')).toBeTruthy();
});

it('edits a sleep log; a wake-up before bed is an error that holds Save', async () => {
  serve({ sleep: [night] });
  await renderSection(<HealthSection />);
  await fireEvent.press(await screen.findByText('6 hr 10 min · 11:10 PM to 5:20 AM · Rested'));
  expect(screen.getByText(/^Sleep, .+ night$/)).toBeTruthy();
  expect(screen.getByText('6 hr 10 min of sleep')).toBeTruthy();
  // Went to bed at 23:10 on the day they woke up: after waking
  await fireEvent.press(screen.getByRole('combobox', { name: 'Went to bed' }));
  await fireEvent.press(await screen.findByRole('togglebutton', { name: longDay(t) }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  expect(await screen.findByText('Waking up has to come after going to bed')).toBeTruthy();
  expect(screen.queryByText(/of sleep$/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Save changes' }).props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(screen.getByRole('button', { name: 'Clear this log' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'DELETE', path: '/tracking/sleep/s' });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Log cleared', action: 'Undo' });
});

it('logs movement with how hard it felt and what it is counted in', async () => {
  serve();
  await renderSection(<HealthSection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Move' }));
  expect(screen.getByText('Log movement')).toBeTruthy();
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Football' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Hard' }));
  await fireEvent.press(screen.getByRole('combobox', { name: 'Counted in' }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Laps' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Save' }));
  expect(outbox.entries[0]).toMatchObject({
    method: 'POST',
    path: '/tracking/fitness',
    body: { fitnessActivityId: 'f', fitnessIntensityId: 'i3', quantity: 30, quantityUnit: 'laps', date: t },
  });
  expect(useToastStore.getState().current).toMatchObject({ message: 'Football logged', action: 'Undo' });
});

it('pages older months of movement: hidden until “Show …”, which skips an empty month (QR-History)', async () => {
  const cur = monthOf(t);
  const older = shiftMonth(cur, -2);
  const football: FitnessLog = { ...walk, id: 'old', fitnessActivityId: 'f', fitnessActivity: activities[1], date: at(`${older}-15`) };
  serve({ fitness: [walk, football] });
  await renderSection(<HealthSection />);
  expect(await screen.findByText('Walking')).toBeTruthy();
  expect(screen.queryByText('Football')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: `Show ${monthName(older)}` }));
  expect(await screen.findByText('Football')).toBeTruthy();
  expect(screen.getByText(`Showing ${monthName(cur)}, ${monthName(shiftMonth(cur, -1))} and ${monthName(older)}`)).toBeTruthy();
});

it('editing movement while the intensities aren’t loaded keeps the saved intensity (should-fix 5)', async () => {
  serve({ fitness: [walk] });
  // The reference list couldn't be read (a refusal is never retried)
  jest.spyOn(growthApi, 'fitnessIntensities').mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Not found'));
  await renderSection(<HealthSection />);
  await fireEvent.press(await screen.findByText('Walking'));
  await fireEvent.press(screen.getByRole('combobox', { name: 'Counted in' }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Laps' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Save changes' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/tracking/fitness/m', body: { fitnessIntensityId: 'i2', quantityUnit: 'laps' } });
});

it('logs food with an amount in their own words', async () => {
  serve();
  await renderSection(<HealthSection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Food' }));
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Honey' }));
  await fireEvent.changeText(screen.getByLabelText('How much, if you want'), 'a spoonful');
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/nutrition', body: { nutritionFoodId: 'h', quantity: 'a spoonful', date: t } });
});

it('keeps Save enabled with a note too long, but sends nothing (GR-Study-note-error)', async () => {
  const nativeFocus = jest.requireActual('@react-native/jest-preset/jest/MockNativeMethods').default.focus as jest.Mock;
  serve();
  await renderSection(<HealthSection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Food' }));
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Honey' }));
  await fireEvent.changeText(screen.getByLabelText('Note'), 'x'.repeat(600));
  expect(screen.getByText('Notes can be up to 500 characters. This one is 600.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).not.toBeDisabled();
  nativeFocus.mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(outbox.pendingCount).toBe(0);
  expect(nativeFocus).toHaveBeenCalled();
});

it('logs several fitrah practices at once, the button counting them', async () => {
  serve();
  await renderSection(<HealthSection />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Fitrah' }));
  expect(screen.getByText('Only you can see this.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' }).props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Miswak' }));
  await fireEvent.press(screen.getByRole('togglebutton', { name: 'Clipping nails' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save 2 practices' }));
  expect(outbox.entries[0]).toMatchObject({ method: 'POST', path: '/tracking/fitrah-practices', body: { practices: ['p1', 'p2'], date: t } });
  expect(await screen.findByText('Miswak, Clipping nails')).toBeTruthy();
});

it('opens a log sheet straight away when asked', async () => {
  serve();
  await renderSection(<HealthSection startLogging="food" />);
  expect(await screen.findByText('Log food')).toBeTruthy();
});

it('waits for the activities before it opens from Today, so the form comes filled in', async () => {
  serve({ fitness: [walk] });
  let arrive: (v: typeof activities) => void = () => undefined;
  jest.spyOn(growthApi, 'fitnessActivities').mockReturnValue(new Promise((r) => (arrive = r)));
  await renderSection(<HealthSection startLogging="move" />);
  await screen.findByText('30 minutes · Moderate');
  expect(screen.queryByText('Log movement')).toBeNull();
  await act(async () => arrive(activities));
  expect(await screen.findByText('Log movement')).toBeTruthy();
  expect(screen.getByRole('togglebutton', { name: 'Walking' }).props.accessibilityState).toMatchObject({ checked: true });
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

it('leaves the form they opened themselves alone when the lists arrive late', async () => {
  serve({ fitness: [walk] });
  let arrive: (v: typeof activities) => void = () => undefined;
  jest.spyOn(growthApi, 'fitnessActivities').mockReturnValue(new Promise((r) => (arrive = r)));
  const onStarted = jest.fn();
  await renderSection(<HealthSection startLogging="move" onStarted={onStarted} />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Food' }));
  expect(await screen.findByText('Log food')).toBeTruthy();
  await act(async () => arrive(activities));
  await waitFor(() => expect(onStarted).toHaveBeenCalled());
  expect(screen.getByText('Log food')).toBeTruthy();
  expect(screen.queryByText('Log movement')).toBeNull();
});
