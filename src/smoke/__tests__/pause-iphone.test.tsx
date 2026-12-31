import '../__testutils__/mocks';
import { act, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ApplePlan } from '@/features/pause/iphone';
import { usePauseSettings } from '@/features/pause/settings';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** Screen time on an iPhone with Apple's, in the real app: Apple asks, keeps the list to itself, and gets the plan. */
jest.mock('../../../modules/pause', () => ({ native: null }));
jest.mock('../../../modules/pause/iphone', () => ({
  apple: Object.fromEntries(['setPlan', 'clear', 'status', 'ask', 'choose'].map((name) => [name, jest.fn()])),
  UsualDay: 'UsualDay',
  shortcut: null,
}));
const { apple } = jest.requireMock<{ apple: Record<string, jest.Mock> }>('../../../modules/pause/iphone');
let iphone: { allowed: boolean; chosen: number; turnedBack: string; prayed: string[] };
const plan = (): ApplePlan => JSON.parse(apple.setPlan.mock.calls.at(-1)![0]);

beforeEach(() => {
  useSmokeClock();
  iphone = { allowed: true, chosen: 0, turnedBack: '{}', prayed: [] };
  for (const f of Object.values(apple)) f.mockReset().mockResolvedValue(undefined);
  apple.status.mockImplementation(async () => ({ ...iphone }));
  apple.ask.mockImplementation(async () => (iphone.allowed = true));
  apple.choose.mockImplementation(async () => (iphone.chosen = 3));
});
afterEach(async () => {
  await tearDown();
  usePauseSettings.setState({ userId: null });
  jest.useRealTimers();
});

it('says what Apple will ask before it asks, and that we never learn which apps', async () => {
  iphone.allowed = false;
  await setUp();
  await openApp('/settings/pause');
  await screen.findByText(/Apple never tells Muhasabah which apps you chose/);
  expect(apple.ask).not.toHaveBeenCalled();
  await press(screen.getByRole('button', { name: 'Go on' }));
  await screen.findByRole('button', { name: 'Apps that ask you first' });
});

it('turns on with the first apps they choose, with the prayers, and gives each of them a limit', async () => {
  await setUp();
  await openApp('/settings/pause');
  expect(plan()).toMatchObject({ on: false, limit: 0, twice: true, openFor: [5, 15, 30] });
  await press(await screen.findByRole('button', { name: 'Apps that ask you first' }));
  await screen.findByRole('button', { name: 'Apps that ask you first, 3 chosen' });
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  expect(plan()).toMatchObject({ on: true, cards: [{ title: 'Do you want to open this now?', body: '' }], words: { prayFirst: 'Pray first' } });
  await press(screen.getByRole('radio', { name: /close after 30 minutes a day/ }));
  await waitFor(() => expect(plan().limit).toBe(30));
  await press(screen.getByRole('button', { name: 'Turn all off' }));
  await waitFor(() => expect(plan().on).toBe(false));
});

it('has its place on Today: what it can do, then that it works, and never a time', async () => {
  iphone.allowed = false;
  await setUp();
  await openApp('/today');
  const place = async () => within(await screen.findByTestId('screen-time-today'));
  (await place()).getByText('Do you open some apps without thinking?');
  expect(apple.ask).not.toHaveBeenCalled();
  await act(async () => router.push('/settings/pause'));
  iphone = { ...iphone, allowed: true, chosen: 3, turnedBack: '{"2026-12-14":1}' };
  await act(async () => router.push('/today'));
  await waitFor(async () => (await place()).getByText('Your apps ask you first'));
  (await place()).getByText('Once today you decided not to open one.');
  (await place()).getByText(/doesn’t tell apps how long you use it/);
  expect((await place()).queryByText(/\d+ (min|h)/)).toBeNull();
});
