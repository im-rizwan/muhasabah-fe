import '../__testutils__/mocks';
import { screen, waitFor } from '@testing-library/react-native';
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
