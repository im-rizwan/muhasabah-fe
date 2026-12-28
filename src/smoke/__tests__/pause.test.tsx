import '../__testutils__/mocks';
import { act, screen, waitFor } from '@testing-library/react-native';
import { DEFAULTS, readSettings, usePauseSettings } from '@/features/pause/settings';
import type { NativePlan } from '@/features/pause/plan';
import { forgetPersonal } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** The pause before other apps, in the real app on an Android phone: nothing until it's asked for, and each switch explained first. */
jest.mock('../../../modules/pause', () => ({
  native: Object.fromEntries(['setPlan', 'clear', 'status', 'rest', 'use', 'apps', 'icons', 'preview', 'openUseSettings', 'openOverSettings', 'openAppPage'].map((name) => [name, jest.fn()])),
}));
const { native } = jest.requireMock<{ native: Record<string, jest.Mock> }>('../../../modules/pause');
let phone: { use: boolean; over: boolean; running: boolean; restUntil: number; turnedBack: string; prayed: string[] };
const plan = (): NativePlan => JSON.parse(native.setPlan.mock.calls.at(-1)![0]);
const settings = () => usePauseSettings.getState().settings;

beforeEach(() => {
  useSmokeClock();
  phone = { use: true, over: true, running: true, restUntil: 0, turnedBack: '{}', prayed: [] };
  for (const f of Object.values(native)) f.mockReset().mockResolvedValue(undefined);
  native.status.mockImplementation(async () => phone);
  native.icons.mockResolvedValue({});
  native.apps.mockResolvedValue(JSON.stringify([
    { id: 'com.instagram.android', name: 'Instagram', kind: 'social', canPause: true },
    { id: 'maps', name: 'Maps', kind: '', canPause: true },
    { id: 'dialer', name: 'Phone', kind: '', canPause: false },
  ]));
  native.use.mockResolvedValue(JSON.stringify([
    { day: '2026-12-20', apps: { 'com.instagram.android': 190, maps: 20, dialer: 8 } },
    { day: '2026-12-21', apps: { 'com.instagram.android': 40 } },
  ]));
});
afterEach(async () => {
  await tearDown();
  usePauseSettings.setState({ userId: null });
  jest.useRealTimers();
});

it('is off for everyone, and says what Android’s switch is for before it opens', async () => {
  phone.use = false;
  await setUp();
  await openApp('/settings');
  await press(await screen.findByRole('button', { name: 'Pause before apps, Off. See how long you use your phone' }));
  await screen.findByText(/It can’t see what’s in your apps/);
  expect(plan()).toMatchObject({ on: false, apps: {} });
  expect(native.openUseSettings).not.toHaveBeenCalled();
  await press(screen.getByRole('button', { name: 'Open phone settings' }));
  expect(native.openUseSettings).toHaveBeenCalledTimes(1);
  // Held back by Android in an app from outside a store
  await screen.findByText(/Allow restricted settings/);
});

it('shows the phone’s use, suggests the one that takes most, and turns on in two presses', async () => {
  phone.over = false;
  await setUp();
  await openApp('/settings/pause');
  await screen.findByLabelText('Instagram, 3 h 10 min');
  // Less than it is now, and never a harsh cut
  screen.getByRole('button', { name: 'Try a 2 h limit' });
  await press(screen.getByRole('button', { name: 'Add a pause' }));
  expect(screen.queryByRole('button', { name: 'Add a pause' })).toBeNull();
  expect(plan()).toMatchObject({ on: false, apps: { 'com.instagram.android': 'Instagram' } });
  await press(await screen.findByRole('switch', { name: 'Pause before these apps' }));
  await waitFor(() => expect(plan().on).toBe(true));
  expect(native.openOverSettings).toHaveBeenCalledTimes(1);
  await screen.findByText('One more switch');
});

it('offers what they choose, and shows it', async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: 'Add a pause' }));
  await press(await screen.findByRole('radio', { name: /^A dhikr/ }));
  await press(screen.getByRole('radio', { name: 'Alhamdulillah' }));
  await waitFor(() => expect(plan().cards).toEqual([expect.objectContaining({ kind: 'dhikr', title: 'Alhamdulillah', times: 3 })]));
  await press(screen.getByRole('button', { name: 'See how it looks' }));
  expect(native.preview).toHaveBeenCalledWith('com.instagram.android');
});

it('knows the prayers for those who turned it on, and leaves them out when asked', async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: 'Add a pause' }));
  expect(plan().prayers).toBeNull();
  await press(await screen.findByRole('switch', { name: 'Pause before these apps' }));
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  expect(plan().words.prayer.first).toBe('Pray first');
  await press(screen.getByRole('switch', { name: 'Say when a prayer is in' }));
  await waitFor(() => expect(plan().prayers).toBeNull());
});

it('sets a daily limit at once, and gives more time only after a minute', async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: 'Add a pause' }));
  await press(await screen.findByRole('switch', { name: 'Pause before these apps' }));
  await press(await screen.findByRole('button', { name: /^Instagram, Pause/ }));
  await press(await screen.findByRole('radio', { name: '30 min a day' }));
  await waitFor(() => expect(plan().limits).toEqual({ 'com.instagram.android': 1_800_000 }));
  await press(await screen.findByRole('button', { name: /^Instagram, Pause · 30 min a day/ }));
  await press(await screen.findByRole('radio', { name: '1 h a day' }));
  await screen.findByText(/changing it takes a minute/);
  expect(settings().limits).toEqual({ 'com.instagram.android': 30 });
  expect(screen.getByRole('button', { name: /^Change it in/ })).toBeDisabled();
  await act(async () => jest.advanceTimersByTime(61_000));
  await press(await screen.findByRole('button', { name: 'Change it' }));
  await waitFor(() => expect(settings().limits).toEqual({ 'com.instagram.android': 60 }));
});

it('takes on the further choices, all of them off until then', async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: 'Add a pause' }));
  await press(await screen.findByRole('switch', { name: 'Pause before these apps' }));
  await waitFor(() => expect(plan()).toMatchObject({ on: true, hours: null, season: null, instead: null }));
  expect(settings().began).toEqual({ day: '2026-12-14', average: 190 });
  await press(screen.getByRole('radio', { name: /^What you’re opening it for/ }));
  await waitFor(() => expect(plan().cards).toEqual([expect.objectContaining({ kind: 'ask', afters: [5, 15] })]));
  await press(screen.getByRole('switch', { name: 'Offer something from my day' }));
  await waitFor(() => expect(plan().instead?.page).toBe('muhasabah:///today'));
  await press(screen.getByRole('radio', { name: 'At night' }));
  await waitFor(() => expect(plan().hours?.spans.length).toBeGreaterThan(15));
  await press(screen.getByRole('radio', { name: 'Ramadan' }));
  await waitFor(() => expect(plan().season?.from.startsWith('2027-02')).toBe(true));
  await screen.findByText(/^From 8 February( 2027)? to \d+ March( 2027)?, by the calendar in Muhasabah/);
  await press(screen.getByRole('radio', { name: 'Year-round' }));
  await waitFor(() => expect(plan().season).toBeNull());
});

it('takes the limit it suggests, and holds nobody to it until it is switched on', async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: 'Try a 2 h limit' }));
  await screen.findByRole('button', { name: /^Instagram, Pause · 2 h a day/ });
  expect(plan()).toMatchObject({ on: false, limits: {} });
  await press(await screen.findByRole('switch', { name: 'Pauses and limits' }));
  await waitFor(() => expect(plan().limits).toEqual({ 'com.instagram.android': 7_200_000 }));
});

it('leaves calls out of the apps to choose from', async () => {
  await setUp();
  await openApp('/settings/pause-apps');
  await press(await screen.findByRole('switch', { name: 'Maps' }));
  await waitFor(() => expect(settings().apps).toEqual({ maps: 'Maps' }));
  expect(screen.queryByRole('switch', { name: 'Phone' })).toBeNull();
});

it('says how often they turned back, and can bring the pause back the same day', async () => {
  phone = { ...phone, restUntil: Date.now() + 3_600_000, turnedBack: '{"2026-12-21":4}' };
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: 'Add a pause' }));
  await press(await screen.findByRole('switch', { name: 'Pause before these apps' }));
  await screen.findByText('Resting until tomorrow');
  await screen.findByText(/You turned back 4 times/);
  await press(screen.getByRole('button', { name: 'Bring the pause back' }));
  expect(native.rest).toHaveBeenCalledWith(0);
});

const chosen = async () => {
  await setUp();
  await openApp('/settings/pause');
  await press(await screen.findByRole('button', { name: 'Add a pause' }));
  await press(await screen.findByRole('switch', { name: 'Pause before these apps' }));
  await waitFor(() => expect(plan().on).toBe(true));
  native.clear.mockClear();
};

it('forgets everything on the phone when they sign out', async () => {
  await chosen();
  const { id } = useAuthStore.getState().user!;
  await act(async () => useAuthStore.getState().signOut());
  await waitFor(() => expect(native.clear).toHaveBeenCalled());
  expect(settings()).toEqual(DEFAULTS);
  expect(readSettings(id)).toEqual(DEFAULTS);
});

it('and when everything they had is erased while they stay: the next change starts from nothing', async () => {
  await chosen();
  await act(async () => forgetPersonal({ again: true }));
  expect(native.clear).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(plan()).toMatchObject({ on: false, apps: {} }));
  await act(async () => usePauseSettings.getState().change({ wait: 10 }));
  expect(readSettings(useAuthStore.getState().user!.id)).toEqual({ ...DEFAULTS, wait: 10 });
});
