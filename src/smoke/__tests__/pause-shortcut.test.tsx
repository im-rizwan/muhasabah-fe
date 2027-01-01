import '../__testutils__/mocks';
import { act, screen, waitFor, within } from '@testing-library/react-native';
import { Linking } from 'react-native';
import type { ShortcutPlan } from '@/features/pause/shortcut';
import { DEFAULTS, usePauseSettings } from '@/features/pause/settings';
import { useAuthStore } from '@/store/auth';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** An iPhone in a build without Apple's approval: nothing is offered, and an automation made with 1.2 to 1.4 goes on. */
jest.mock('../../../modules/pause', () => ({ native: null }));
jest.mock('../../../modules/pause/iphone', () => ({
  apple: null,
  shortcut: { ...Object.fromEntries(['setShortcut', 'clear', 'shortcutStatus', 'preview'].map((name) => [name, jest.fn()])), isQuiet: () => false, addListener: jest.fn() },
}));
const { shortcut } = jest.requireMock<{ shortcut: Record<string, jest.Mock> }>('../../../modules/pause/iphone');
let iphone: { ran: boolean; turnedBack: string; prayed: string[] };
const plan = (): ShortcutPlan => JSON.parse(shortcut.setShortcut.mock.calls.at(-1)![0]);

beforeEach(() => {
  useSmokeClock();
  iphone = { ran: false, turnedBack: '{}', prayed: [] };
  for (const name of ['setShortcut', 'clear', 'shortcutStatus', 'preview']) shortcut[name].mockReset().mockResolvedValue(undefined);
  shortcut.shortcutStatus.mockImplementation(async () => ({ ...iphone }));
});
afterEach(async () => {
  await tearDown();
  usePauseSettings.setState({ userId: null });
  jest.useRealTimers();
});

const older = async () => act(async () => usePauseSettings.getState().change({ on: true }));

it('offers nothing that can’t work yet, and leads nobody into Shortcuts', async () => {
  await setUp();
  await openApp('/settings');
  await screen.findByRole('button', { name: /^Reminders/ });
  expect(screen.queryByRole('button', { name: /^Screen time/ })).toBeNull();
  await tearDown();
  await setUp();
  await openApp('/settings/pause');
  await screen.findByText('Not on the iPhone yet');
  expect(screen.queryByText(/Shortcuts/)).toBeNull();
  expect(plan().on).toBe(false);
});

it('goes on for whoever set it up before, also when the app starts anew', async () => {
  await setUp();
  await openApp('/settings');
  await older();
  await press(await screen.findByRole('button', { name: 'Screen time, On' }));
  await screen.findByText('It goes on asking you');
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  expect(plan()).toMatchObject({ on: true, wait: 5000, again: 600_000, cards: [{ kind: 'breath' }], words: { leave: 'No, not now', closed: '{app} stays closed for now', prayer: { first: 'Pray first' } } });
  // Read from the phone again, as a new start does
  const { userId, load } = usePauseSettings.getState();
  await act(async () => usePauseSettings.setState({ userId: null, settings: DEFAULTS }));
  await act(async () => load(userId));
  expect(usePauseSettings.getState().settings.on).toBe(true);
  await waitFor(() => expect(plan()).toMatchObject({ on: true }));
});

it('can be turned off, and asks them to delete the automation too', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await setUp();
  await openApp('/settings');
  await older();
  await press(await screen.findByRole('button', { name: 'Screen time, On' }));
  await press(await screen.findByRole('button', { name: 'Turn it off' }));
  await screen.findByText('It’s off');
  await waitFor(() => expect(plan().on).toBe(false));
  await press(screen.getByRole('button', { name: 'Open Shortcuts' }));
  expect(open).toHaveBeenLastCalledWith('shortcuts://');
});

it('forgets it when they sign out', async () => {
  await setUp();
  await openApp('/settings');
  await older();
  shortcut.clear.mockClear();
  await act(async () => useAuthStore.getState().signOut());
  await waitFor(() => expect(shortcut.clear).toHaveBeenCalled());
  expect(usePauseSettings.getState().settings).toEqual(DEFAULTS);
});

it('has no place on Today, and for whoever set it up before it says there that it works', async () => {
  iphone = { ran: true, turnedBack: '{"2026-12-14":1}', prayed: [] };
  await setUp();
  await openApp('/today');
  expect(screen.queryByTestId('screen-time-today')).toBeNull();
  await older();
  const place = within(await screen.findByTestId('screen-time-today'));
  await place.findByText('Your apps ask you first');
  place.getByText('Once today you decided not to open one.');
});
