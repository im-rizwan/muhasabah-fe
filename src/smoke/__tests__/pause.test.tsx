import '../__testutils__/mocks';
import { act, screen, waitFor, within } from '@testing-library/react-native';
import { DEFAULTS, readSettings, usePauseSettings } from '@/features/pause/settings';
import type { NativePlan } from '@/features/pause/plan';
import { openQuick } from '@/features/quick/QuickSheet';
import { forgetPersonal } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import { usesSystemGlass } from '@/theme/system-glass';
import type { PauseStatus } from '../../../modules/pause';
import { SMOKE_TEST_TIMEOUT_MS } from '../__testutils__/walk';
import { openApp, press, setUp, tearDown, useSmokeClock } from '../__testutils__/app';

jest.setTimeout(SMOKE_TEST_TIMEOUT_MS);

/** Screen time, in the real app on an Android phone: the figures first, one question for each app, and the truth about whether it works. */
jest.mock('../../../modules/pause', () => ({
  native: Object.fromEntries(['setPlan', 'clear', 'status', 'opened', 'wanted', 'use', 'apps', 'icons', 'preview', 'openUseSettings', 'openOverSettings', 'openBackgroundSettings', 'openAppPage'].map((name) => [name, jest.fn()])),
}));
const { native } = jest.requireMock<{ native: Record<string, jest.Mock> }>('../../../modules/pause');
const FINE: PauseStatus = { use: true, over: true, running: true, background: true, restricted: false, maker: 'google', missed: null, shown: 0, looked: 0, saw: null, sawAt: 0, noted: '[]', trouble: '', turnedBack: '{}', prayed: [] };
let phone: PauseStatus;
const plan = (): NativePlan => JSON.parse(native.setPlan.mock.calls.at(-1)![0]);
const settings = () => usePauseSettings.getState().settings;
const IG = 'com.instagram.android';

beforeEach(() => {
  useSmokeClock();
  phone = { ...FINE };
  for (const f of Object.values(native)) f.mockReset().mockResolvedValue(undefined);
  native.status.mockImplementation(async () => ({ ...phone }));
  native.icons.mockResolvedValue({});
  native.apps.mockResolvedValue(JSON.stringify([
    { id: IG, name: 'Instagram', kind: 'social', canPause: true },
    { id: 'maps', name: 'Maps', kind: '', canPause: true },
    { id: 'dialer', name: 'Phone', kind: '', canPause: false },
  ]));
  native.use.mockResolvedValue(JSON.stringify([
    { day: '2026-12-13', apps: { [IG]: 190, maps: 20, dialer: 8 } },
    { day: '2026-12-14', apps: { [IG]: 40, dialer: 2 } },
  ]));
});
afterEach(async () => {
  await tearDown();
  usePauseSettings.setState({ userId: null });
  jest.useRealTimers();
});

/** "When I open Instagram": the answer, and Save. */
async function choose(app: RegExp, answer: RegExp, time?: string) {
  await press(await screen.findByRole('button', { name: app }));
  await press(await screen.findByRole('radio', { name: answer }));
  if (time) await press(await screen.findByRole('togglebutton', { name: time }));
  await press(screen.getByRole('button', { name: 'Save' }));
}

it('says what Android’s switch is for before it opens', async () => {
  phone.use = false;
  await setUp();
  await openApp('/settings');
  await press(await screen.findByRole('button', { name: 'Screen time, How long you use your phone' }));
  await screen.findByText(/never what’s in them\. It stays on this phone/);
  expect(plan()).toMatchObject({ on: false, apps: {} });
  expect(native.openUseSettings).not.toHaveBeenCalled();
  await press(screen.getByRole('button', { name: 'Go on' }));
  expect(native.openUseSettings).toHaveBeenCalledTimes(1);
  // Held back by Android in an app from outside a store
  await screen.findByText(/Allow restricted settings/);
});

it('shows today first, with a usual day named as one, and any day of the week on a press', async () => {
  await setUp();
  await openApp('/settings/pause');
  await screen.findByText('Today so far');
  screen.getByText('42 min');
  screen.getByText('Your usual day: 3 h 38 min');
  screen.getByRole('button', { name: 'Instagram, 40 min' });
  // Not an app that a question could come before
  expect(screen.queryByRole('button', { name: /^Phone, 2 min/ })).toBeNull();
  await press(screen.getByRole('button', { name: /^Sunday, 3 h 38 min/ }));
  screen.getByText('Your most used apps on Sunday');
  screen.getByRole('button', { name: 'Instagram, 3 h 10 min' });
});

it('asks one question for each app, and each thing of the phone when it’s needed', async () => {
  phone = { ...phone, over: false, background: false, maker: 'oneplus' };
  await setUp();
  await openApp('/settings/pause');
  await choose(/^Instagram/, /^Ask me first/);
  await waitFor(() => expect(plan()).toMatchObject({ on: true, apps: { [IG]: 'Instagram' }, limits: {} }));
  await screen.findByText('One more OK from your phone');
  await screen.findByText('One thing is missing');
  screen.getByRole('button', { name: 'Instagram, 40 min, Doesn’t work yet' });
  phone.over = true;
  await press(screen.getByRole('button', { name: 'Go on' }));
  expect(native.openOverSettings).toHaveBeenCalledTimes(1);
  await screen.findByText('So that your phone doesn’t stop it');
  phone.background = true;
  await press(screen.getByRole('button', { name: 'Go on' }));
  expect(native.openBackgroundSettings).toHaveBeenCalledTimes(1);
  // OnePlus has switches of its own, which nobody can read
  await screen.findByText('Switch on “Allow auto launch”.');
  await press(screen.getByRole('button', { name: 'I’ve done this' }));
  screen.getByRole('button', { name: 'Instagram, 40 min, Asks you first' });
});

it('sets a time limit in its place, and takes either back at once', async () => {
  await setUp();
  await openApp('/settings/pause');
  await choose(/^Instagram/, /^Limit my time/, '1 hour');
  await waitFor(() => expect(plan()).toMatchObject({ on: true, limits: { [IG]: 3_600_000 }, limitTitles: { [IG]: 'Your 1 hour for today is over' } }));
  await screen.findByText('Instagram now closes after 1 hour a day');
  await press(await screen.findByRole('button', { name: 'Instagram, 40 min, Closes after 1 hour a day' }));
  await press(await screen.findByRole('togglebutton', { name: '30 minutes' }));
  await screen.findByText(/already used Instagram for 40 min today, so it closes now/);
  await press(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(plan().limits).toEqual({ [IG]: 1_800_000 }));
  await choose(/^Instagram/, /^Turn it off, open as usual/);
  await waitFor(() => expect(plan()).toMatchObject({ on: false, apps: {}, limits: {} }));
  await screen.findByText('Instagram opens as usual');
});

it('turns all off in one press, and back on', async () => {
  await setUp();
  await openApp('/settings/pause');
  await choose(/^Instagram/, /^Ask me first/);
  await press(await screen.findByRole('button', { name: 'Turn all off' }));
  await waitFor(() => expect(plan().on).toBe(false));
  screen.getByRole('button', { name: 'Instagram, 40 min' });
  await press(screen.getByRole('button', { name: 'Turn on again' }));
  await waitFor(() => expect(plan()).toMatchObject({ on: true, apps: { [IG]: 'Instagram' } }));
});

it('never says that it asks when it doesn’t: it says what is wrong, and leads to what puts it right', async () => {
  await setUp();
  await openApp('/settings/pause');
  await choose(/^Instagram/, /^Ask me first/);
  phone = { ...phone, running: false, background: false, missed: JSON.stringify({ app: IG, at: Date.now() - 60_000, stopped: true }) };
  await openApp('/settings/pause');
  await screen.findByText('Instagram opened without us');
  await press(screen.getByRole('button', { name: 'Put it right' }));
  await screen.findByText('So that your phone doesn’t stop it');
});

it('shows what it saw and did, for one picture that says what is wrong', async () => {
  const at = Date.now() - 1000;
  phone = { ...phone, looked: at, saw: 'maps', sawAt: at, noted: JSON.stringify([{ at, app: IG, did: 'refused' }]) };
  await setUp();
  await openApp('/settings/pause');
  await choose(/^Instagram/, /^Ask me first/);
  await press(await screen.findByRole('link', { name: 'Is it working?' }));
  await screen.findByText(/^The last app it saw open: Maps, at /);
  screen.getByText('Your phone held our page back, so we laid it over the app');
});

it('leads from “Change or turn off this limit” to that app', async () => {
  native.wanted.mockResolvedValueOnce(IG);
  await setUp();
  await openApp('/settings/pause');
  await screen.findByText('When I open Instagram');
});

it('leaves calls out of all apps', async () => {
  await setUp();
  await openApp('/settings/pause-apps');
  await choose(/^Maps/, /^Ask me first/);
  await waitFor(() => expect(settings().apps).toEqual({ maps: 'Maps' }));
  expect(screen.queryByText('Phone')).toBeNull();
});

it('shows on the question page what they choose, and the prayers unless they say no', async () => {
  await setUp();
  await openApp('/settings/pause');
  await choose(/^Instagram/, /^Ask me first/);
  await waitFor(() => expect(plan().prayers?.times.length).toBeGreaterThan(50));
  await press(await screen.findByRole('button', { name: /^The question page/ }));
  await press(await screen.findByRole('radio', { name: /^A dhikr/ }));
  await press(screen.getByRole('radio', { name: 'Alhamdulillah' }));
  await waitFor(() => expect(plan().cards).toEqual([expect.objectContaining({ kind: 'dhikr', title: 'Alhamdulillah', line: '3 times, if you’d like to' })]));
  await press(screen.getByRole('button', { name: 'See an example' }));
  expect(native.preview).toHaveBeenLastCalledWith(IG, false);
  await press(screen.getByRole('link', { name: 'See the page at prayer time' }));
  expect(native.preview).toHaveBeenLastCalledWith(IG, true);
  await press(screen.getByRole('switch', { name: /^Tell me when it’s time to pray/ }));
  await waitFor(() => expect(plan().prayers).toBeNull());
});

const chosen = async () => {
  await setUp();
  await openApp('/settings/pause');
  await choose(/^Instagram/, /^Ask me first/);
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
  await act(async () => usePauseSettings.getState().change({ line: false }));
  expect(readSettings(useAuthStore.getState().user!.id)).toEqual({ ...DEFAULTS, line: false });
});

it('is under Quick, and has its place on Today before anything was allowed: no figure, only what it can do', async () => {
  phone.use = false;
  await setUp();
  await openApp('/today');
  const place = within(await screen.findByTestId('screen-time-today'));
  place.getByText('How long are you on your phone?');
  expect(place.queryByText(/\d+ (min|h)/)).toBeNull();
  // Nothing is asked for until they press it
  expect(native.use).not.toHaveBeenCalled();
  expect(native.openUseSettings).not.toHaveBeenCalled();
  // Apple's own bar has no button here to press (quick.test.tsx)
  if (usesSystemGlass()) await act(async () => openQuick());
  else await press(screen.getByRole('button', { name: 'Quick' }));
  await screen.findByRole('button', { name: 'Screen time, How long you use your phone' });
});

it('says on Today how long the phone was used, and what they decided', async () => {
  phone.turnedBack = '{"2026-12-14":2}';
  await setUp();
  await openApp('/today');
  await screen.findByRole('button', { name: '42 min so far today, on this phone' });
  await act(async () => usePauseSettings.getState().change({ on: true, apps: { [IG]: 'Instagram' } }));
  screen.getByText('1 app asks you before it opens');
  screen.getByText('Twice today you decided not to open one.');
});

it('can be taken off Today, with a way back at once and later on its own page', async () => {
  await setUp();
  await openApp('/today');
  await press(await screen.findByRole('button', { name: 'Screen time on Today' }));
  await press(await screen.findByRole('button', { name: 'Take it off Today' }));
  await waitFor(() => expect(screen.queryByTestId('screen-time-today')).toBeNull());
  expect(settings().line).toBe(false);
  await press(await screen.findByRole('button', { name: 'Undo' }));
  await screen.findByTestId('screen-time-today');
  expect(settings().line).toBe(true);
});
