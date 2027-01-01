import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PermissionsAndroid } from 'react-native';
import { __setAdapterForTests, request } from '@/api/client';
import { trackingPrayersApi } from '@/api/tracking-prayers';
import { saveSettings, settingsFrom, useReminderSettings } from '@/features/reminders/settings';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { World } from '@/web-demo/world';
import { openApp, pathname, press, settle, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { SMOKE_NEW_USER, SMOKE_USER } from '../__testutils__/server';

/** Reminders in the real app: asked for once, set in Settings, and in step with what is logged. */
const { native } = jest.requireMock<{ native: Record<string, (...args: unknown[]) => Promise<unknown>> }>('../../../modules/reminders');
let plans: { items: { id: string; about: string[] }[]; settled: string[] }[] = [];
let cleared = 0;

beforeEach(() => {
  useSmokeClock();
  plans = [];
  cleared = 0;
  jest.spyOn(native, 'setPlan').mockImplementation(async (plan, settled) => void plans.push({ ...JSON.parse(plan as string), settled: settled as string[] }));
  jest.spyOn(native, 'clear').mockImplementation(async () => void (cleared += 1));
  jest.spyOn(native, 'requestPermission').mockResolvedValue(true);
  jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted');
});
afterEach(async () => {
  await tearDown();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const settings = () => useReminderSettings.getState().settings;
const turnOn = () => screen.findByRole('button', { name: 'Turn on reminders' });
/** The same, as Today offers it. */
const offered = () => screen.findByRole('button', { name: /^Log without opening the app\..* Turn on about ten a day$/ });
const news = 'Your reminders do more now';
const says = (words: RegExp) => screen.findByRole('button', { name: words });

describe('asked once', () => {
  it('in the first steps, after the prayer times, and goes on whatever the answer', async () => {
    await setUp({ user: SMOKE_NEW_USER });
    await openApp('/onboarding/reminders');
    await press(await turnOn());
    await waitFor(() => expect(pathname()).toBe('/onboarding/ahead'));
    expect(settings()).toMatchObject({ on: true, offered: true });
  });

  it('on Today for someone who already had the app; closing it is the last they hear of it', async () => {
    await setUp();
    await openApp('/today');
    await offered();
    await press(screen.getByRole('button', { name: 'Close “Log without opening the app”' }));
    expect(screen.queryByText('Log without opening the app')).toBeNull();
    expect(settings()).toMatchObject({ on: false, offered: true });
    expect(plans).toEqual([]);
  });

  it('keeps the choice when the phone says no, and shows in Settings what to do', async () => {
    jest.spyOn(native, 'requestPermission').mockResolvedValue(false);
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied');
    jest.spyOn(native, 'status').mockResolvedValue({ allowed: false, late: 0, next: null });
    const open = jest.spyOn(native, 'openNotificationSettings');
    await setUp();
    await openApp('/settings/reminders');
    await press(await screen.findByRole('switch', { name: 'Reminders' }));
    await press(await screen.findByRole('button', { name: 'Open phone settings' }));
    expect(open).toHaveBeenCalled();
  });
});

describe('for someone whose reminders were on before there were levels', () => {
  const had = async (more: object = {}) => {
    // At home, wherever this runs: travelling is said first
    await setUp({ user: { ...SMOKE_USER, timezone: null } });
    saveSettings(SMOKE_USER.id, { on: true, offered: true, told: false, ...more });
    await openApp('/today');
  };

  it('says once what changed, and one press brings back what they had', async () => {
    await had();
    await says(/They say when a prayer’s time begins, and ask where you prayed.*about ten a day\. Choose how many$/);
    await press(screen.getByRole('button', { name: 'Go back to how it was' }));
    expect(settings()).toMatchObject({ on: true, told: true, details: 'prayed', calls: { FAJR: false, ZUHR: false, ISHA: false }, prayers: { FAJR: true, ISHA: true } });
    expect(screen.queryByText(news)).toBeNull();
  });

  it('closed, it keeps them like this, and doesn’t come back', async () => {
    await had();
    await press(await screen.findByRole('button', { name: `Close “${news}”` }));
    expect(screen.queryByText(news)).toBeNull();
    expect(settings()).toMatchObject({ on: true, told: true, details: 'where', calls: { ZUHR: true } });
  });

  it('leads to the levels, and isn’t there on coming back', async () => {
    await had();
    await press(await says(/Choose how many$/));
    await waitFor(() => expect(pathname()).toBe('/settings/reminders'));
    expect(settings()).toMatchObject({ told: true, details: 'where', calls: { ZUHR: true } });
  });

  it('names only what is new to them, and nothing when nothing is', async () => {
    await had({ calls: { FAJR: true, ZUHR: false, ASR: false, MAGHRIB: false, ISHA: false } });
    await says(/They ask where you prayed once you say you have\. Choose how many$/);
    await act(async () => useReminderSettings.getState().change({ told: false, discreet: true }));
    expect(screen.queryByText(news)).toBeNull();
  });

  it('someone who had the calls with 1.1.0 hears only of what is new, and keeps them on going back', async () => {
    const calls = { FAJR: false, ZUHR: true, ASR: true, MAGHRIB: true, ISHA: true };
    // As 1.1.0 kept them: with the calls, and without anything of the levels. As 1.0.0 did, there were none
    const kept = settingsFrom(JSON.stringify({ on: true, offered: true, calls, since: '' }));
    expect([kept.hadCalls, settingsFrom(JSON.stringify({ on: true, offered: true })).hadCalls, settingsFrom(JSON.stringify({ calls, told: true })).hadCalls]).toEqual([true, undefined, undefined]);
    await had(kept);
    await says(/They ask where you prayed once you say you have\. /);
    await press(screen.getByRole('button', { name: 'Go back to how it was' }));
    expect(settings()).toMatchObject({ told: true, details: 'prayed', calls: { FAJR: false, ZUHR: true, ISHA: true } });
    expect(screen.queryByText(news)).toBeNull();
  });
});

describe('in step with the day', () => {
  it('plans the weeks ahead when turned on, and tells the phone the moment a prayer is logged', async () => {
    await setUp({ server: 'empty' });
    await openApp('/today');
    await act(async () => useReminderSettings.getState().change({ on: true, offered: true }));
    await act(async () => void (await new Promise((r) => setTimeout(r, 500))));
    expect(plans.at(-1)!.items.length).toBeGreaterThan(80);
    expect(plans.at(-1)!.settled).toEqual([]);
    await press(await screen.findByRole('checkbox', { name: /^Dhuhr: / }));
    await act(async () => void (await new Promise((r) => setTimeout(r, 500))));
    expect(plans.at(-1)!.settled).toEqual(['2026-12-14/ZUHR']);
    // Beside it only what goes to their other devices: how they want to be reminded, and that this phone does it
    expect(outbox.entries.filter((e) => e.kind !== 'reminders.share').map((e) => (e.vars as { prayerName: string }).prayerName)).toEqual(['ZUHR']);
  });

  it('takes every reminder away on signing out, and forgets what they were made from', async () => {
    await setUp();
    await openApp('/today');
    await press(await offered());
    const before = cleared;
    await act(async () => void useAuthStore.setState({ status: 'signedOut', user: null }));
    await settle();
    expect(cleared).toBeGreaterThan(before);
  });

  it('and when the account is deleted, which leaves the app’s pages before anyone is signed out', async () => {
    await setUp();
    await openApp('/today');
    await press(await offered());
    const before = cleared;
    await act(async () => router.replace('/goodbye'));
    await settle();
    expect(screen.getByText('Your account has been deleted')).toBeTruthy();
    expect(useAuthStore.getState().status).toBe('signedOut');
    expect(cleared).toBeGreaterThan(before);
  });
});

it('doesn’t ask in the morning about an Isha logged since', async () => {
  jest.setSystemTime(new Date(2026, 11, 14, 6, 30));
  await setUp();
  jest.spyOn(trackingPrayersApi, 'daily').mockResolvedValue({ items: [{ id: 'x', prayerName: 'ISHA', prayerStatusId: 's', date: '2026-12-13T00:00:00.000Z' }], total: 1, page: 1, totalPages: 1, limit: 100 } as never);
  await openApp('/today');
  await act(async () => useReminderSettings.getState().change({ on: true, offered: true }));
  // As long as it takes: a fixed half second isn't enough on a busy computer
  await waitFor(() => expect(plans.at(-1)!.settled).toContain('2026-12-13/ISHA'), { timeout: 10_000 });
});

describe('Settings › Reminders', () => {
  const open = async () => {
    await setUp();
    await openApp('/settings/reminders');
    await press(await screen.findByRole('switch', { name: 'Reminders' }));
    await screen.findByRole('radio', { name: /^Steady/ });
  };

  const eachKind = async () => press(await screen.findByRole('button', { name: 'Choose each kind yourself' }));

  it('starts on Steady, changes to any of the five at once, and says when the mix is someone’s own', async () => {
    await open();
    expect(screen.getByRole('radio', { name: /^Steady/ })).toBeChecked();
    await press(screen.getByRole('radio', { name: /^Always with you/ }));
    expect(settings()).toMatchObject({ before: true, ending: true, inDay: 'often', night: true, talks: true, again: 'once' });
    await press(screen.getByRole('radio', { name: /^One or two/ }));
    expect(settings()).toMatchObject({ whole: true, prayers: { ASR: false }, before: false });
    await press(screen.getByRole('radio', { name: /^Only whether you prayed/ }));
    expect(settings().details).toBe('prayed');
    await eachKind();
    await press(screen.getByRole('switch', { name: 'Asr' }));
    expect(settings()).toMatchObject({ whole: false, prayers: { ASR: true, ZUHR: false } });
    await screen.findByText(/^You have your own mix/);
  });

  it('has a switch for each prayer and habit, pausing, and what a reminder says', async () => {
    await open();
    await eachKind();
    await press(screen.getByRole('switch', { name: 'Asr' }));
    expect(settings().prayers).toMatchObject({ ASR: false, ZUHR: true });
    await press(screen.getByRole('switch', { name: 'Asr begins' }));
    expect(settings().calls).toMatchObject({ FAJR: false, ASR: false, ZUHR: true });
    await press(screen.getByRole('switch', { name: 'Fajr begins' }));
    expect(settings().calls.FAJR).toBe(true);
    await press(screen.getByRole('radio', { name: /Keep it private/ }));
    expect(settings().discreet).toBe(true);
    await press(screen.getByRole('button', { name: 'Pause all for a week' }));
    expect(settings().pausedUntil).toBe('2026-12-21');
    await press(await screen.findByRole('button', { name: 'Turn back on' }));
    expect(settings().pausedUntil).toBeNull();
  });

  it('says how to help when the phone keeps holding them back', async () => {
    jest.spyOn(native, 'status').mockResolvedValue({ allowed: true, late: 4, next: null });
    const battery = jest.spyOn(native, 'openBatterySettings');
    await open();
    await press(await screen.findByRole('button', { name: 'Open app settings' }));
    expect(battery).toHaveBeenCalled();
  });

  it('offers reminders to the minute only where the phone would hold them back', async () => {
    const status = jest.spyOn(native, 'status').mockResolvedValue({ allowed: true, late: 0, next: null, onTheMinute: false });
    const alarms = jest.spyOn(native, 'openAlarmSettings');
    await open();
    await press((await screen.findAllByRole('button', { name: 'Open phone settings' }))[0]!);
    expect(alarms).toHaveBeenCalled();
    expect(status).toHaveBeenCalled();
    await eachKind();
    for (const name of ['Dhuhr', 'Asr', 'Maghrib', 'Isha']) await press(screen.getByRole('switch', { name: `${name} begins` }));
    expect(screen.queryByText('Have them come to the minute')).toBeNull();
  });

  it('names what is switched off in the phone’s own settings', async () => {
    jest.spyOn(native, 'status').mockResolvedValue({ allowed: true, blockedChannels: ['evening'], late: 0, next: null });
    await open();
    await screen.findByText(/^Your evening and habits: switched off/);
  });

  it('is reached from Settings, which says whether they are on', async () => {
    await setUp();
    await openApp('/settings');
    await fireEvent.press(await screen.findByRole('button', { name: /^Reminders/ }));
    await waitFor(() => expect(pathname()).toBe('/settings/reminders'));
  });
});

it('on a new phone, says that their reminders came along before anything else, and one press has them here', async () => {
  // A Friday has a note of its own
  jest.setSystemTime(new Date(2026, 11, 18, 9, 0));
  await setUp();
  __setAdapterForTests(new World('rich', '2026-12-18', SMOKE_USER).direct);
  await request('PUT /reminders', { body: { how: { discreet: true }, phone: { id: 'phone-one-0001', name: 'Android phone', on: true, seen: '2026-12-18' } } });
  await openApp('/today');
  await press(await screen.findByRole('button', { name: /^Your reminders came along\..* Turn them on here$/ }));
  await waitFor(() => expect(settings()).toMatchObject({ on: true, discreet: true }));
  await waitFor(() => expect(plans.length).toBeGreaterThan(0));
});

it('opens the verse behind an encouragement, whole, with one thing to do', async () => {
  await setUp();
  await openApp('/way-back');
  await screen.findByText(/Quran 39:53/);
  await press(screen.getByRole('button', { name: 'Begin with today' }));
  await waitFor(() => expect(pathname()).toBe('/today'));
});

