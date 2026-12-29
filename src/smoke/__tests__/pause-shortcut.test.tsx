import '../__testutils__/mocks';
import { act, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import type { ShortcutPlan } from '@/features/pause/shortcut';
import { DEFAULTS, usePauseSettings } from '@/features/pause/settings';
import { useAuthStore } from '@/store/auth';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** The pause on an iPhone that has no permission from Apple: through an automation in Shortcuts, which only the person can make. */
jest.mock('../../../modules/pause', () => ({ native: null }));
jest.mock('../../../modules/pause/iphone', () => ({
  apple: null,
  UsualDay: null,
  shortcut: { ...Object.fromEntries(['setShortcut', 'clear', 'shortcutStatus', 'rest', 'preview'].map((name) => [name, jest.fn()])), isQuiet: () => false, addListener: jest.fn() },
}));
const { shortcut } = jest.requireMock<{ shortcut: Record<string, jest.Mock> }>('../../../modules/pause/iphone');
let iphone: { ran: boolean; turnedBack: string; prayed: string[]; restUntil: number };
const plan = (): ShortcutPlan => JSON.parse(shortcut.setShortcut.mock.calls.at(-1)![0]);

beforeEach(() => {
  useSmokeClock();
  iphone = { ran: false, turnedBack: '{}', prayed: [], restUntil: 0 };
  for (const name of ['setShortcut', 'clear', 'shortcutStatus', 'rest', 'preview']) shortcut[name].mockReset().mockResolvedValue(undefined);
  shortcut.shortcutStatus.mockImplementation(async () => ({ ...iphone }));
});
afterEach(async () => {
  await tearDown();
  usePauseSettings.setState({ userId: null });
  jest.useRealTimers();
});

it('is off, promises no figures and no limits, and says how to set it up once it’s on', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await setUp();
  await openApp('/settings');
  await press(await screen.findByRole('button', { name: 'Pause before apps, Off' }));
  const on = await screen.findByRole('switch', { name: 'Pause before apps' });
  expect(plan()).toMatchObject({ on: false });
  expect(screen.queryByText(/usual day|Daily limit/)).toBeNull();
  await press(on);
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  expect(plan()).toMatchObject({ on: true, wait: 5000, again: 600_000, cards: [{ kind: 'breath' }], words: { leave: 'Leave it for now', prayer: { first: 'Pray first' } } });
  await screen.findByText(/“Run Immediately”/);
  await screen.findByText(/The app shows for a moment before the pause comes/);
  await press(screen.getByRole('button', { name: 'Open Shortcuts' }));
  expect(open).toHaveBeenCalledWith('shortcuts://');
});

it('says when it works, offers what an iPhone can, and rests for a day', async () => {
  iphone = { ...iphone, ran: true, restUntil: Date.now() + 3_600_000 };
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('switch', { name: 'Pause before apps' }));
  await screen.findByText('It works');
  expect(screen.queryByRole('radio', { name: /What you’re opening it for/ })).toBeNull();
  await press(screen.getByRole('radio', { name: /^A dhikr/ }));
  await waitFor(() => expect(plan().cards).toEqual([expect.objectContaining({ kind: 'dhikr', title: 'Subhanallah', times: 3 })]));
  await press(screen.getByRole('button', { name: 'Bring the pause back' }));
  expect(shortcut.rest).toHaveBeenCalledWith(0);
});

it('asks them to delete the automation too, once it’s off', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await setUp();
  await openApp('/settings/pause');
  const toggle = await screen.findByRole('switch', { name: 'Pause before apps' });
  const notice = 'Remove the automation in Shortcuts too';
  expect(screen.queryByText(notice)).toBeNull();
  await press(toggle);
  expect(screen.queryByText(notice)).toBeNull();
  await press(screen.getByRole('switch', { name: 'Pause before apps' }));
  await screen.findByText(notice);
  await press(screen.getByRole('button', { name: 'Open Shortcuts' }));
  expect(open).toHaveBeenLastCalledWith('shortcuts://');
});

it('forgets it when they sign out', async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('switch', { name: 'Pause before apps' }));
  shortcut.clear.mockClear();
  await act(async () => useAuthStore.getState().signOut());
  await waitFor(() => expect(shortcut.clear).toHaveBeenCalled());
  expect(usePauseSettings.getState().settings).toEqual(DEFAULTS);
});
