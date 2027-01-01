import '../__testutils__/mocks';
import { act, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';
import type { Asked, Chosen } from '../../../modules/pause/iphone';
import type { ApplePlan } from '@/features/pause/iphone';
import { usePauseSettings } from '@/features/pause/settings';
import type { ShortcutPlan } from '@/features/pause/shortcut';
import { useAuthStore } from '@/store/auth';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** Screen time on an iPhone, in the real app: Apple asks, keeps the names to itself, and gets a rule for each app. */
jest.mock('../../../modules/pause', () => ({ native: null }));
jest.mock('../../../modules/pause/iphone', () => ({
  apple: Object.fromEntries(['setPlan', 'clear', 'status', 'ask', 'choose', 'opened', 'wanted'].map((name) => [name, jest.fn()])),
  PhoneUseReport: 'PhoneUseReport',
  ChosenLabel: 'ChosenLabel',
  shortcut: { ...Object.fromEntries(['setShortcut', 'clear', 'shortcutStatus', 'preview'].map((name) => [name, jest.fn()])), isQuiet: () => false, addListener: jest.fn() },
}));
const { apple, shortcut } = jest.requireMock<{ apple: Record<string, jest.Mock>; shortcut: Record<string, jest.Mock> }>('../../../modules/pause/iphone');
const INSTAGRAM: Chosen = { kind: 'app', id: 'sealed-1' };
const SOCIAL: Chosen = { kind: 'group', id: 'sealed-2' };
let iphone: { allowed: boolean; chosen: Chosen[]; turnedBack: string; prayed: string[] };
let ran: boolean;
let list: Chosen[];
const plan = (): ApplePlan => JSON.parse(apple.setPlan.mock.calls.at(-1)![0]);
const older = (): ShortcutPlan => JSON.parse(shortcut.setShortcut.mock.calls.at(-1)![0]);

beforeEach(() => {
  useSmokeClock();
  iphone = { allowed: true, chosen: [], turnedBack: '{}', prayed: [] };
  ran = false;
  list = [INSTAGRAM, SOCIAL];
  for (const f of [...Object.values(apple), ...['setShortcut', 'clear', 'shortcutStatus', 'preview'].map((n) => shortcut[n])]) f.mockReset().mockResolvedValue(undefined);
  apple.status.mockImplementation(async () => ({ ...iphone }));
  apple.opened.mockResolvedValue(false);
  apple.wanted.mockResolvedValue(null);
  apple.ask.mockImplementation(async (): Promise<Asked> => ((iphone.allowed = true), 'yes'));
  apple.choose.mockImplementation(async () => ({ tooMany: false, chosen: (iphone.chosen = list) }));
  shortcut.shortcutStatus.mockImplementation(async () => ({ ran, turnedBack: '{}', prayed: [] }));
});
afterEach(async () => {
  await tearDown();
  usePauseSettings.setState({ userId: null });
  jest.useRealTimers();
});

const page = async () => {
  await setUp();
  await openApp('/settings/pause');
};

it('says why, and what Apple will say, before Apple asks', async () => {
  iphone.allowed = false;
  await page();
  await screen.findByText(/We need it to show you how long you use your iPhone, to ask you before an app opens/);
  screen.getByText(/Tap “Continue” there/);
  expect(apple.ask).not.toHaveBeenCalled();
  expect(screen.queryByText(/Shortcuts/)).toBeNull();
  await press(screen.getByRole('button', { name: 'Go on' }));
  await screen.findByRole('button', { name: 'Choose apps' });
});

it('says what to do when Apple’s question didn’t end in a yes', async () => {
  iphone.allowed = false;
  await page();
  for (const [answer, words] of [
    ['no', 'It isn’t allowed yet'],
    ['passcode', 'Your iPhone needs a passcode first'],
    ['managed', 'This iPhone doesn’t allow it'],
  ] as const) {
    apple.ask.mockResolvedValueOnce(answer);
    await press(await screen.findByRole('button', { name: 'Go on' }));
    await screen.findByText(words);
  }
});

it('never leaves the page empty, or the button waiting, when the iPhone doesn’t answer', async () => {
  const never = () => new Promise(() => undefined);
  const app = AppState as { currentState: string };
  const was = app.currentState;
  app.currentState = 'active';
  // The page's two waits, in a moment
  const { setTimeout: later, setInterval: every } = globalThis;
  const soon = jest.spyOn(globalThis, 'setTimeout').mockImplementation(((f: () => void, ms?: number) => later(f, ms === 4000 ? 50 : ms)) as typeof setTimeout);
  const often = jest.spyOn(globalThis, 'setInterval').mockImplementation(((f: () => void, ms?: number) => every(f, ms === 20000 ? 300 : ms)) as typeof setInterval);
  apple.status.mockImplementation(never);
  apple.ask.mockImplementation(never);
  await page();
  await press(await screen.findByRole('button', { name: 'Go on' }));
  expect(screen.queryByText('That didn’t work')).toBeNull();
  await act(async () => new Promise<void>((done) => void later(done, 400)));
  screen.getByText('That didn’t work');
  soon.mockRestore();
  often.mockRestore();
  app.currentState = was;
  // And the next answer counts
  apple.ask.mockResolvedValueOnce('yes');
  apple.status.mockImplementation(async () => ({ ...iphone }));
  await press(screen.getByRole('button', { name: 'Go on' }));
  await screen.findByRole('button', { name: 'Choose apps' });
});

it('asks first before what they chose, with the prayers, and gives one of them a limit', async () => {
  await page();
  expect(plan()).toMatchObject({ on: false, apps: [], limits: {} });
  await press(await screen.findByRole('button', { name: 'Choose apps' }));
  await screen.findByText('These 2 now ask you first');
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  expect(plan()).toMatchObject({ on: true, apps: ['sealed-1', 'sealed-2'], limits: {}, cards: [], words: { ask: 'Do you want to open {app} now?', prayFirst: 'Pray first' } });
  await press(screen.getAllByRole('button', { name: 'Asks you first' })[0]);
  await screen.findByText('When I open this app');
  await press(screen.getByRole('radio', { name: /Limit my time/ }));
  await press(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText('That app now closes after 30 minutes a day');
  expect(plan()).toMatchObject({ limits: { 'sealed-1': { minutes: 30, title: 'Your 30 minutes for today are over' } } });
  await press(screen.getByRole('button', { name: 'Turn all off' }));
  await waitFor(() => expect(plan().on).toBe(false));
  await press(screen.getByRole('button', { name: 'Turn on again' }));
  await waitFor(() => expect(plan()).toMatchObject({ on: true, limits: { 'sealed-1': { minutes: 30 } } }));
});

it('says so when it’s more than Apple takes, and changes nothing', async () => {
  await page();
  apple.choose.mockResolvedValueOnce({ tooMany: true, chosen: [] });
  await press(await screen.findByRole('button', { name: 'Choose apps' }));
  await screen.findByText('That’s more than 50');
  expect(plan().on).toBe(false);
});

it('opens on the app whose limit they pressed to change', async () => {
  iphone.chosen = [INSTAGRAM];
  await setUp();
  await openApp('/settings');
  await act(async () => usePauseSettings.getState().change({ on: true, apps: { 'sealed-1': '' }, limits: { 'sealed-1': 45 } }));
  apple.wanted.mockResolvedValueOnce('sealed-1');
  await press(await screen.findByRole('button', { name: /^Screen time/ }));
  await screen.findByText('When I open this app');
  screen.getByText(/After 45 minutes, it closes until tomorrow/);
});

it('tells someone who used Shortcuts that it isn’t needed any more, before Apple asks', async () => {
  iphone.allowed = false;
  await page();
  expect(screen.queryByText('You don’t need Shortcuts any more')).toBeNull();
  await act(async () => usePauseSettings.getState().change({ on: true }));
  await screen.findByText('You don’t need Shortcuts any more');
  screen.getByRole('button', { name: 'Go on' });
});

it('lets what they set up in Shortcuts go on until they chose here, then asks them to delete it', async () => {
  ran = true;
  await page();
  await act(async () => usePauseSettings.getState().change({ on: true }));
  await screen.findByText('You don’t need Shortcuts any more');
  await waitFor(() => expect(older().on).toBe(true));
  await press(screen.getByRole('button', { name: 'Choose apps' }));
  await screen.findByText('You can delete the old automation');
  await waitFor(() => expect(older().on).toBe(false));
  expect(plan().on).toBe(true);
  await press(screen.getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(screen.queryByText('You can delete the old automation')).toBeNull());
});

it('forgets it, Apple’s part too, when they sign out', async () => {
  await page();
  await screen.findByRole('button', { name: 'Choose apps' });
  apple.clear.mockClear();
  shortcut.clear.mockClear();
  await act(async () => useAuthStore.getState().signOut());
  await waitFor(() => expect(apple.clear).toHaveBeenCalled());
});

it('has its place on Today: what it can do, then that it works, and never a time', async () => {
  iphone.allowed = false;
  await setUp();
  await openApp('/today');
  const place = async () => within(await screen.findByTestId('screen-time-today'));
  (await place()).getByText('Do you open some apps without thinking?');
  expect(apple.ask).not.toHaveBeenCalled();
  await act(async () => router.push('/settings/pause'));
  iphone = { ...iphone, allowed: true, chosen: [INSTAGRAM], turnedBack: '{"2026-12-14":1}' };
  await act(async () => router.push('/today'));
  await waitFor(async () => (await place()).getByText('Your apps ask you first'));
  (await place()).getByText('Once today you decided not to open one.');
  (await place()).getByText(/doesn’t tell apps how long you use it/);
  expect((await place()).queryByText(/\d+ (min|h)/)).toBeNull();
});
