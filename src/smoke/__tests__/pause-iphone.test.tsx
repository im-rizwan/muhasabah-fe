import '../__testutils__/mocks';
import { act, screen, waitFor } from '@testing-library/react-native';
import type { ApplePlan } from '@/features/pause/iphone';
import { usePauseSettings } from '@/features/pause/settings';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** The pause's page on an iPhone, in the real app: Apple asks, keeps the list to itself, and gets the plan. */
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
  await press(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByRole('button', { name: /^Choose apps/ });
});

it('turns on for the chosen apps, with the prayers, and is off until then', async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: /^Choose apps/ }));
  await screen.findByRole('button', { name: /^Change apps, 3 chosen/ });
  expect(plan()).toMatchObject({ on: false, limit: 0, twice: true, openFor: [5, 15, 30] });
  await press(screen.getByRole('switch', { name: 'Pause before these apps' }));
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  expect(plan()).toMatchObject({ on: true, cards: [{ title: 'Is this what you want right now?', body: '' }], words: { prayFirst: 'Pray first' } });
  await press(screen.getByRole('radio', { name: 'A dhikr, There to say if you’d like to' }));
  await waitFor(() => expect(plan().cards[0]!.body).toMatch(/^Subhanallah, 3 times\. Only if you’d like to/));
  expect(screen.queryByRole('radio', { name: /What you’re opening it for/ })).toBeNull();
});

it('makes a change that gives more time wait a minute, the list of apps too', async () => {
  iphone.chosen = 2;
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('switch', { name: 'Pause before these apps' }));
  await press(await screen.findByRole('radio', { name: '30 min a day' }));
  await waitFor(() => expect(plan().limit).toBe(30));
  await press(screen.getByRole('button', { name: /^Change apps/ }));
  await screen.findByText(/changing it takes a minute/);
  expect(apple.choose).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(61_000));
  await press(await screen.findByRole('button', { name: 'Change it' }));
  await waitFor(() => expect(apple.choose).toHaveBeenCalledTimes(1));
});
