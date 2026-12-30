import '../__testutils__/mocks';
import { act, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import type { ShortcutPlan } from '@/features/pause/shortcut';
import { DEFAULTS, usePauseSettings } from '@/features/pause/settings';
import { useAuthStore } from '@/store/auth';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** Screen time on an iPhone that has no permission from Apple: through an automation in Shortcuts, which only the person can make. */
jest.mock('../../../modules/pause', () => ({ native: null }));
jest.mock('../../../modules/pause/iphone', () => ({
  apple: null,
  UsualDay: null,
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

const setItUp = async () => {
  await press(await screen.findByRole('button', { name: /^Set up/ }));
  await press(await screen.findByRole('checkbox', { name: 'Step 1 done' }));
  await press(screen.getByRole('button', { name: 'Open Shortcuts' }));
};

it('promises no figures and no limits, and leads through the steps in Apple’s app', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await setUp();
  await openApp('/settings');
  await press(await screen.findByRole('button', { name: 'Screen time, Asks you before an app opens' }));
  await screen.findByText(/Apple doesn’t let us show it here/);
  expect(plan()).toMatchObject({ on: false });
  expect(screen.queryByText(/usual day|Limit my time/)).toBeNull();
  await setItUp();
  expect(open).toHaveBeenCalledWith('shortcuts://');
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  expect(plan()).toMatchObject({ on: true, wait: 5000, again: 600_000, cards: [{ kind: 'breath' }], words: { leave: 'No, not now', closed: '{app} stays closed for now', prayer: { first: 'Pray first' } } });
});

it('is still on when the app starts anew, though the apps are known only to Shortcuts', async () => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await setUp();
  await openApp('/settings/pause');
  await setItUp();
  await waitFor(() => expect(plan()).toMatchObject({ on: true }));
  // Read from the phone again, as a new start does
  const { userId, load } = usePauseSettings.getState();
  await act(async () => usePauseSettings.setState({ userId: null, settings: DEFAULTS }));
  await act(async () => load(userId));
  expect(usePauseSettings.getState().settings.on).toBe(true);
  await waitFor(() => expect(plan()).toMatchObject({ on: true }));
});

it('says to try it until iOS has run it, helps when it didn’t come, and then that it works', async () => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await setUp();
  await openApp('/settings/pause');
  await act(async () => usePauseSettings.getState().change({ on: true }));
  await screen.findByText('Now try it');
  await press(screen.getByRole('button', { name: 'It didn’t come?' }));
  await screen.findByText(/Check that “Is Opened” is ticked/);
  await tearDown();
  iphone.ran = true;
  await setUp();
  await openApp('/settings/pause');
  await act(async () => usePauseSettings.getState().change({ on: true }));
  await screen.findByText('It works');
  screen.getByRole('button', { name: 'Set up another app' });
});

it('asks them to delete the automation too, once it’s off', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await setUp();
  await openApp('/settings/pause');
  await act(async () => usePauseSettings.getState().change({ on: true }));
  expect(screen.queryByText('It’s off')).toBeNull();
  await press(await screen.findByRole('button', { name: 'Turn it off' }));
  await screen.findByText('It’s off');
  await press(screen.getByRole('button', { name: 'Open Shortcuts' }));
  expect(open).toHaveBeenLastCalledWith('shortcuts://');
});

it('forgets it when they sign out', async () => {
  await setUp();
  await openApp('/settings/pause');
  await screen.findByText(/Apple doesn’t let us show it here/);
  await act(async () => usePauseSettings.getState().change({ on: true }));
  shortcut.clear.mockClear();
  await act(async () => useAuthStore.getState().signOut());
  await waitFor(() => expect(shortcut.clear).toHaveBeenCalled());
  expect(usePauseSettings.getState().settings).toEqual(DEFAULTS);
});
