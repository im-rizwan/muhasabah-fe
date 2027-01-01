import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { __serverAnswersForTests, http } from '@/api/client';
import { ApiError } from '@/api/errors';
import { healthApi } from '@/api/health';
import { listsApi, type CustomItem } from '@/api/lists';
import { prayerTimesApi } from '@/api/prayer-times';
import { queryClient } from '@/api/query-client';
import type { User } from '@/api/types';
import { referenceApi, usersApi } from '@/api/users';
import { routineApi } from '@/api/routine';
import { __resetWakeForTests, noteServerAnswered, useServerWake } from '@/api/wake';
import { useToastStore } from '@/components/ui/Toast';
import { PrayerTimesScreen } from '@/features/prayer-times/PrayerTimesScreen';
import { CONFIG, currentToast, renderScreen, resetScreenState, TIMES } from '@/features/today/test-utils';
import { geocode, locate } from '@/services/location';
import { useAuthStore } from '@/store/auth';
import { outbox, setSyncOwnerResolver, useSyncStatus } from '@/sync';
import { markReachable, markUnreachable } from '@/sync/connection';
import { __resetConnectionCheckForTests } from '../connection';
import { ConnectionScreen } from '../ConnectionScreen';
import { saveProfile, beforeOf } from '../mutations';
import { GEOCODE_WAIT_MS, LOCATE_WAIT_MS, ProfileScreen } from '../ProfileScreen';
import { SettingsHubScreen } from '../SettingsHubScreen';

__serverAnswersForTests();

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismissTo: jest.fn() };
  return { router, useRouter: () => router, useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]), usePathname: () => '/settings' };
});
const mockRouter = (jest.requireMock('expo-router') as { router: Record<string, jest.Mock> }).router;
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('@/services/location', () => ({ locate: jest.fn(), geocode: jest.fn(), formatCoordinates: () => '' }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), land: jest.fn(), pass: jest.fn(), selection: jest.fn(), success: jest.fn() } }));
jest.mock('@/components/ui/Loader', () => {
  const { Text } = jest.requireActual('react-native');
  return { Loader: ({ label }: { label?: string }) => <Text accessibilityRole="progressbar">{label}</Text> };
});

const mockLocate = locate as jest.Mock;
const mockGeocode = geocode as jest.Mock;
/** Where Prayer times' "Add your city" and Location go. */
const ADD_CITY_HREF = '/settings/profile?from=prayer-times';

const AISHA: User = {
  id: 'u1',
  email: 'aisha@example.com',
  isEmailVerified: true,
  displayName: 'Āʼishah Rahman',
  age: 29,
  city: 'Pune',
  country: 'India',
  isOnboarded: true,
  latitude: 18.52,
  longitude: 73.86,
  timezone: 'Asia/Kolkata',
  lastLoginAt: null,
  isActive: true,
  createdAt: '2026-10-01T09:00:00.000Z',
  updatedAt: '2026-12-14T09:00:00.000Z',
};
const place = (id: string, name: string, archivedAt: string | null = null): CustomItem => ({ id, name, isDefault: id.startsWith('d'), archivedAt, usageCount: 0 });
const COUNTRIES = [
  { code: 'IN', name: 'India' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'GB', name: 'United Kingdom' },
];

function serve({ profile = AISHA as User | Error | 'never', config = CONFIG as unknown } = {}) {
  const p = jest.spyOn(usersApi, 'profile');
  if (profile === 'never') p.mockReturnValue(new Promise(() => undefined));
  else if (profile instanceof Error) p.mockRejectedValue(profile);
  else p.mockResolvedValue(profile);
  jest.spyOn(referenceApi, 'countries').mockResolvedValue(COUNTRIES);
  const c = jest.spyOn(prayerTimesApi, 'config');
  if (config instanceof Error) c.mockRejectedValue(config);
  else c.mockResolvedValue(config as typeof CONFIG);
  jest.spyOn(prayerTimesApi, 'today').mockResolvedValue(TIMES);
  jest.spyOn(routineApi, 'calendar').mockResolvedValue({ versions: [], switches: [], excused: [] });
  jest.spyOn(listsApi, 'read').mockResolvedValue([place('d1', 'Home'), place('d2', 'Masjid'), place('d3', 'Work'), place('m1', 'Nani’s house'), place('m2', 'Office musalla'), place('m3', 'Gym'), place('m4', 'Old flat', '2026-11-01T00:00:00.000Z')]);
}

const settle = () => act(async () => await new Promise((r) => setTimeout(r, 0)));
/** Renders, then lets the first answers (and the query cache's batched notifications) land inside act. */
async function show(ui: Parameters<typeof renderScreen>[0]) {
  await renderScreen(ui);
  await settle();
  await settle();
}

beforeEach(() => {
  useAuthStore.setState({ user: AISHA, status: 'signedIn' });
  useSyncStatus.setState({ storedOnDevice: true });
  __resetConnectionCheckForTests();
  mockGeocode.mockResolvedValue({ latitude: 19.07609, longitude: 72.877426 });
});
afterEach(async () => {
  await settle();
  outbox.detach();
  setSyncOwnerResolver(null);
  resetScreenState();
  useAuthStore.setState({ status: 'signedOut' });
  useSyncStatus.setState({ pendingCount: 0, needsAttention: 0, lastSyncedAt: null, state: 'online' });
  jest.restoreAllMocks();
  mockLocate.mockReset();
  mockGeocode.mockReset();
  for (const f of Object.values(mockRouter)) if (jest.isMockFunction(f)) f.mockClear();
});

// ---------------------------------------------------------------------------
// ST-Settings
// ---------------------------------------------------------------------------

describe('Settings (ST-Settings)', () => {
  it('shows who they are and every row with what it holds', async () => {
    serve();
    await show(<SettingsHubScreen />);
    expect(screen.getByRole('header', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByText('Āʼishah Rahman')).toBeTruthy();
    expect(screen.getByText('Pune, India · Edit your profile')).toBeTruthy();
    expect(screen.getByText('Email, password and devices')).toBeTruthy();
    expect(await screen.findByText('Calculated for Pune')).toBeTruthy();
    expect(screen.getByText('Places you pray, dhikr, fasts, food and more')).toBeTruthy();
    expect(screen.getByText('Everything synced')).toBeTruthy();
  });

  it('every row opens its real screen; close goes back', async () => {
    serve();
    await show(<SettingsHubScreen />);
    const opens: [RegExp | string, string][] = [
      [/^Āʼishah Rahman, Pune, India · Edit your profile$/, '/settings/profile'],
      // Each row reads its subtitle too
      ['Account, Email, password and devices', '/account'],
      ['Prayer times, Calculated for Pune', '/prayer-times'],
      ['Choices when you log, Places you pray, dhikr, fasts, food and more', '/settings/lists'],
      ['Your privacy, Only you can read what you log', '/settings/privacy'],
      ['Connection, Everything synced', '/settings/connection'],
    ];
    for (const [name, href] of opens) {
      await fireEvent.press(screen.getByRole('button', { name }));
      expect(mockRouter.push).toHaveBeenLastCalledWith(href);
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Close settings' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('the Prayer times row has its line while the settings load (no jump)', async () => {
    serve({ config: new Promise(() => undefined) });
    jest.spyOn(prayerTimesApi, 'config').mockReturnValue(new Promise(() => undefined));
    await show(<SettingsHubScreen />);
    expect(screen.getByText('How your times are worked out')).toBeTruthy();
  });

  it('no name yet: the email stands in, the initials don’t come from it', async () => {
    const NO_NAME = { ...AISHA, displayName: null } as unknown as User;
    useAuthStore.setState({ user: NO_NAME, status: 'signedIn' });
    serve({ profile: NO_NAME });
    await show(<SettingsHubScreen />);
    expect(screen.getByText('aisha@example.com')).toBeTruthy();
    // The avatar is hidden from screen readers (the name is beside it)
    expect(screen.queryByText('A', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('?', { includeHiddenElements: true })).toBeTruthy();
  });

  it('says how prayer times are worked out, and when they aren’t set up', async () => {
    serve({ config: { ...CONFIG, calculationMode: 'MANUAL', apiMethod: null } });
    await show(<SettingsHubScreen />);
    expect(await screen.findByText('Times you enter')).toBeTruthy();
  });

  it('a profile changed on another device reaches the account on this one', async () => {
    serve({ profile: { ...AISHA, displayName: 'Aisha R', city: 'Mumbai', updatedAt: '2026-12-15T09:00:00.000Z' } });
    await show(<SettingsHubScreen />);
    expect(await screen.findByText('Aisha R')).toBeTruthy();
    expect(screen.getByText('Mumbai, India · Edit your profile')).toBeTruthy();
    expect(useAuthStore.getState().user?.displayName).toBe('Aisha R');
  });

  it('the Connection row says what is waiting', async () => {
    serve();
    useSyncStatus.setState({ pendingCount: 2, state: 'offline' });
    await show(<SettingsHubScreen />);
    expect(screen.getByText('Some entries are waiting to sync')).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// PR-Profile
// ---------------------------------------------------------------------------

async function openProfile(opts?: Parameters<typeof serve>[0]) {
  serve(opts);
  await show(<ProfileScreen />);
  await screen.findByDisplayValue('Āʼishah Rahman');
}

describe('Profile', () => {
  it('PR-Profile: the saved name, age and place, and who can see them', async () => {
    await openProfile();
    expect(screen.getByRole('button', { name: 'Back to Settings' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Profile' })).toBeTruthy();
    expect(screen.getByDisplayValue('29')).toBeTruthy();
    expect(screen.getByText('How Muhasabah greets you')).toBeTruthy();
    expect(screen.getByText('Where you live')).toBeTruthy();
    expect(within(screen.getByRole('combobox', { name: 'Country' })).getByText('India')).toBeTruthy();
    expect(within(screen.getByRole('combobox', { name: 'City' })).getByText('Pune')).toBeTruthy();
    expect(screen.getByText('Used for prayer times and the Qibla')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use where I am now' })).toBeTruthy();
    expect(screen.getByText('Only you can see this.')).toBeTruthy();
    expect(screen.queryByText(/Prayer times will move/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Settings' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('PR-Loading: skeletons and "Loading" after a moment, never a blank screen', async () => {
    serve({ profile: 'never' });
    await renderScreen(<ProfileScreen />);
    expect(screen.queryByText('Loading')).toBeNull();
    expect(await screen.findByText('Loading')).toBeTruthy();
    expect(screen.queryByLabelText('Your name')).toBeNull();
  });

  it('PR-Profile-errors: says what will work, and sends nothing', async () => {
    await openProfile();
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Aisha 2');
    await fireEvent.changeText(screen.getByLabelText('Age (optional)'), '4');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Use letters, spaces, hyphens and apostrophes')).toBeTruthy();
    expect(screen.getByText('Age can be from 18 to 120')).toBeTruthy();
    expect(outbox.entries).toHaveLength(0);
    // Fixing a field clears its message
    await fireEvent.changeText(screen.getByLabelText('Age (optional)'), '30');
    expect(screen.queryByText('Age can be from 18 to 120')).toBeNull();
  });

  it('minimum age 18: 17 is refused and nothing is sent; 18 is saved', async () => {
    await openProfile();
    await fireEvent.changeText(screen.getByLabelText('Age (optional)'), '17');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Age can be from 18 to 120')).toBeTruthy();
    expect(outbox.entries).toHaveLength(0);
    await fireEvent.changeText(screen.getByLabelText('Age (optional)'), '18');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/users/profile', body: { age: 18 } });
    expect(screen.queryByText('Age can be from 18 to 120')).toBeNull();
    expect(currentToast()).toMatchObject({ message: 'Profile saved' });
  });

  it('an account saved with an age under 18 (an older rule) can still save its name, and keeps its age', async () => {
    const young: User = { ...AISHA, age: 15 };
    useAuthStore.setState({ user: young });
    await openProfile({ profile: young });
    expect(screen.getByDisplayValue('15')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Aisha');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(screen.queryByText('Age can be from 18 to 120')).toBeNull();
    expect(outbox.entries[0].body).toEqual({ displayName: 'Aisha' });
    expect(useAuthStore.getState().user).toMatchObject({ displayName: 'Aisha', age: 15 });
  });

  it('male or female is saved on its own, and can be taken back', async () => {
    await openProfile();
    await fireEvent.press(screen.getByLabelText('Female'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(outbox.entries[0].body).toEqual({ sex: 'FEMALE' });
    expect(useAuthStore.getState().user).toMatchObject({ sex: 'FEMALE' });
    await fireEvent.press(screen.getByLabelText('Female'));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(useAuthStore.getState().user).toMatchObject({ sex: null }));
  });

  it('PR-Profile-saved: what changed is queued, the toast has no Undo, the account follows', async () => {
    await openProfile();
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Aisha');
    await fireEvent.changeText(screen.getByLabelText('Age (optional)'), '');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(outbox.entries[0]).toMatchObject({ method: 'PUT', path: '/users/profile', body: { displayName: 'Aisha', age: null } });
    expect(currentToast()).toMatchObject({ message: 'Profile saved' });
    expect(currentToast()?.action).toBeUndefined();
    expect(useAuthStore.getState().user).toMatchObject({ displayName: 'Aisha', age: null });
    expect(screen.getByDisplayValue('Aisha')).toBeTruthy();
    expect(mockGeocode).not.toHaveBeenCalled();
  });

  it('Save with nothing changed sends nothing, and never says it saved (twice over)', async () => {
    await openProfile();
    for (let i = 0; i < 2; i += 1) {
      await act(async () => useToastStore.setState({ current: null }));
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      await settle();
      expect(outbox.entries).toHaveLength(0);
      expect(currentToast()).toMatchObject({ message: 'No changes to save' });
    }
    expect(mockGeocode).not.toHaveBeenCalled();
  });

  it('a second Save with nothing new, while the last toast is still up, shows nothing more', async () => {
    await openProfile();
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Aisha Khan');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await settle();
    const savedToast = currentToast();
    expect(savedToast).toMatchObject({ message: 'Profile saved' });
    for (let i = 0; i < 2; i += 1) {
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      await settle();
      expect(currentToast()).toBe(savedToast);
    }
    expect(outbox.entries).toHaveLength(1);
    // Once it has gone, a Save with nothing new says so
    await act(async () => useToastStore.setState({ current: null }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await settle();
    expect(currentToast()).toMatchObject({ message: 'No changes to save' });
    const noChanges = currentToast();
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await settle();
    expect(currentToast()).toBe(noChanges);
  });

  describe('a city saved without coordinates (B1)', () => {
    const NO_COORDS: User = { ...AISHA, latitude: null, longitude: null, timezone: null };
    async function openWithoutCoords() {
      useAuthStore.setState({ user: NO_COORDS, status: 'signedIn' });
      await openProfile({ profile: NO_COORDS });
    }

    it('says the city still has to be found; Save looks it up and sends only the coordinates', async () => {
      await openWithoutCoords();
      expect(await screen.findByText('We still need to find Pune on the map')).toBeTruthy();
      expect(screen.getByText('Calculated prayer times depend on where your city is. Save to look it up, or use where you are now.')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(outbox.entries).toHaveLength(1));
      expect(mockGeocode).toHaveBeenCalledWith('Pune', 'India');
      expect(outbox.entries[0]!.body).toEqual({ latitude: 19.08, longitude: 72.88 });
      expect(currentToast()).toMatchObject({ message: 'Profile saved' });
      expect(useAuthStore.getState().user).toMatchObject({ city: 'Pune', latitude: 19.08, longitude: 72.88 });
      expect(screen.queryByText(/on the map/)).toBeNull();
    });

    it('a lookup that fails sends nothing, says so calmly, and never says it saved', async () => {
      mockGeocode.mockResolvedValue(null);
      await openWithoutCoords();
      await act(async () => useToastStore.setState({ current: null }));
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('We couldn’t find Pune on the map')).toBeTruthy();
      expect(screen.getByText('Prayer times need it: try again when you’re online, or use where you are now.')).toBeTruthy();
      expect(outbox.entries).toHaveLength(0);
      expect(currentToast()).toBeNull();
    });

    it('choosing the same city again isn’t a dead end: the next Save tries again', async () => {
      mockGeocode.mockResolvedValueOnce(null);
      await openWithoutCoords();
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('We couldn’t find Pune on the map')).toBeTruthy();
      await fireEvent.press(screen.getByRole('combobox', { name: 'City' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Use this city' }));
      expect(screen.getByText('We still need to find Pune on the map')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(outbox.entries).toHaveLength(1));
      expect(outbox.entries[0]!.body).toEqual({ latitude: 19.08, longitude: 72.88 });
      expect(mockGeocode).toHaveBeenCalledTimes(2);
    });

    it('Use where I am now fills them in for the same city', async () => {
      mockLocate.mockResolvedValue({ ok: true, place: { latitude: 18.5204, longitude: 73.8567, city: 'Pune', country: 'India', countryCode: 'IN' } });
      await openWithoutCoords();
      await fireEvent.press(screen.getByRole('button', { name: 'Use where I am now' }));
      await waitFor(() => expect(screen.queryByText('We still need to find Pune on the map')).toBeNull());
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(outbox.entries).toHaveLength(1));
      expect(mockGeocode).not.toHaveBeenCalled();
      expect(outbox.entries[0]!.body).toEqual({ latitude: 18.52, longitude: 73.86 });
    });

    it('times entered by hand don’t need it: no notice, and Save says nothing changed', async () => {
      mockGeocode.mockResolvedValue(null);
      useAuthStore.setState({ user: NO_COORDS, status: 'signedIn' });
      await openProfile({ profile: NO_COORDS, config: { ...CONFIG, calculationMode: 'MANUAL', apiMethod: null } });
      await waitFor(() => expect(prayerTimesApi.config).toHaveBeenCalled());
      await settle();
      expect(screen.queryByText(/on the map/)).toBeNull();
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(currentToast()).toMatchObject({ message: 'No changes to save' }));
      expect(outbox.entries).toHaveLength(0);
    });
  });

  it('Prayer times “Add your city” → Profile → Save: the times can be worked out again', async () => {
    const NO_COORDS: User = { ...AISHA, latitude: null, longitude: null, timezone: null };
    useAuthStore.setState({ user: NO_COORDS, status: 'signedIn' });
    setSyncOwnerResolver(() => 'u1');
    serve({ profile: NO_COORDS });
    jest.spyOn(prayerTimesApi, 'today').mockRejectedValue(new ApiError(400, 'VALIDATION_ERROR', 'No location'));
    const first = await renderScreen(<PrayerTimesScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Add your city' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith(ADD_CITY_HREF);
    await act(async () => first.unmount());

    await show(<ProfileScreen from="prayer-times" />);
    expect(screen.getByRole('button', { name: 'Back to Prayer times' })).toBeTruthy();
    expect(await screen.findByText('We still need to find Pune on the map')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(outbox.entries[0]!.body).toEqual({ latitude: 19.08, longitude: 72.88 });
    expect(useAuthStore.getState().user).toMatchObject({ latitude: 19.08, longitude: 72.88 });
    await act(async () => screen.unmount());

    // The save goes up; the server works the times out for the place
    jest.spyOn(prayerTimesApi, 'today').mockResolvedValue(TIMES);
    const put = jest.spyOn(http, 'request').mockResolvedValue({ data: { success: true, data: { ...AISHA, latitude: 19.08, longitude: 72.88 } } } as never);
    await act(async () => {
      outbox.attach('u1');
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
    });
    await waitFor(() => expect(outbox.entries).toHaveLength(0));
    expect(put).toHaveBeenCalledWith(expect.objectContaining({ method: 'PUT', url: '/users/profile', data: { latitude: 19.08, longitude: 72.88 } }));
    await show(<PrayerTimesScreen />);
    expect(await screen.findByLabelText(/^Fajr /)).toBeTruthy();
    expect(screen.queryByText('Add your city to calculate times')).toBeNull();
  });

  it('PR-Profile-moved: a new city warns that prayer times will follow it, and goes with its coordinates', async () => {
    await openProfile();
    await fireEvent.press(screen.getByRole('combobox', { name: 'City' }));
    await fireEvent.changeText(screen.getByLabelText('City or town'), '  Mumbai ');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this city' }));
    expect(within(screen.getByRole('combobox', { name: 'City' })).getByText('Mumbai')).toBeTruthy();
    expect(screen.getByText('Prayer times will move to Mumbai')).toBeTruthy();
    expect(screen.getByText('Your times are worked out from your city. When you save, they’ll follow Mumbai from today. Days you’ve already logged stay as they are.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(mockGeocode).toHaveBeenCalledWith('Mumbai', 'India');
    expect(outbox.entries[0]!.body).toEqual({ city: 'Mumbai', country: 'India', latitude: 19.08, longitude: 72.88 });
    expect(useAuthStore.getState().user).toMatchObject({ city: 'Mumbai', latitude: 19.08 });
    expect(screen.queryByText('Prayer times will move to Mumbai')).toBeNull();
  });

  it('the city sheet asks for a real city', async () => {
    await openProfile();
    await fireEvent.press(screen.getByRole('combobox', { name: 'City' }));
    await fireEvent.changeText(screen.getByLabelText('City or town'), 'M');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this city' }));
    expect(screen.getByText('Enter your city or town.')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);
    expect(within(screen.getByRole('combobox', { name: 'City' })).getByText('Pune')).toBeTruthy();
  });

  it('a city that can’t be looked up still saves, and says prayer times need it found', async () => {
    mockGeocode.mockResolvedValue(null);
    await openProfile();
    await fireEvent.press(screen.getByRole('combobox', { name: 'City' }));
    await fireEvent.changeText(screen.getByLabelText('City or town'), 'Mumbai');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this city' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(outbox.entries[0]!.body).toEqual({ city: 'Mumbai', country: 'India' });
    expect(useAuthStore.getState().user).toMatchObject({ city: 'Mumbai', latitude: null, longitude: null });
    expect(currentToast()).toMatchObject({ message: 'Profile saved' });
    expect(await screen.findByText('We couldn’t find Mumbai on the map')).toBeTruthy();
  });

  it('a lookup that never answers (offline) gives up, and the save still goes', async () => {
    mockGeocode.mockReturnValue(new Promise(() => undefined));
    await openProfile();
    await fireEvent.press(screen.getByRole('combobox', { name: 'City' }));
    await fireEvent.changeText(screen.getByLabelText('City or town'), 'Mumbai');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this city' }));
    jest.useFakeTimers();
    try {
      await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeBusy();
      await act(async () => {
        jest.advanceTimersByTime(GEOCODE_WAIT_MS);
      });
    } finally {
      jest.useRealTimers();
    }
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(outbox.entries[0]!.body).toEqual({ city: 'Mumbai', country: 'India' });
  });

  it('times entered by hand don’t follow a city: no warning', async () => {
    await openProfile({ config: { ...CONFIG, calculationMode: 'MANUAL', apiMethod: null } });
    await waitFor(() => expect(prayerTimesApi.config).toHaveBeenCalled());
    await settle();
    await fireEvent.press(screen.getByRole('combobox', { name: 'City' }));
    await fireEvent.changeText(screen.getByLabelText('City or town'), 'Mumbai');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this city' }));
    expect(screen.queryByText(/Prayer times will move/)).toBeNull();
  });

  it('the country chooser: a new country clears the city, which is chosen there, then the move notice follows', async () => {
    await openProfile();
    await fireEvent.press(screen.getByRole('combobox', { name: 'Country' }));
    await fireEvent.changeText(screen.getByLabelText('Search'), 'pak');
    expect(screen.queryByRole('radio', { name: 'India' })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Pakistan' }));
    expect(within(screen.getByRole('combobox', { name: 'Country' })).getByText('Pakistan')).toBeTruthy();
    expect(within(screen.getByRole('combobox', { name: 'City' })).getByText('Choose your city')).toBeTruthy();
    expect(screen.queryByText(/Prayer times will move/)).toBeNull();
    // Save asks for the city first, and sends nothing
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Choose your city.')).toBeTruthy();
    expect(screen.getByLabelText('City or town')).toBeTruthy();
    expect(outbox.entries).toHaveLength(0);
    expect(mockGeocode).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('City or town'), 'Lahore');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this city' }));
    expect(screen.queryByText('Choose your city.')).toBeNull();
    expect(screen.getByText('Prayer times will move to Lahore')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(mockGeocode).toHaveBeenCalledWith('Lahore', 'Pakistan');
    expect(outbox.entries[0]!.body).toMatchObject({ city: 'Lahore', country: 'Pakistan' });
  });

  it('Use where I am now: the phone’s place and its own coordinates', async () => {
    mockLocate.mockResolvedValue({ ok: true, place: { latitude: 51.5072, longitude: -0.1276, city: 'London', country: 'UK', countryCode: 'GB' } });
    await openProfile();
    await fireEvent.press(screen.getByRole('button', { name: 'Use where I am now' }));
    expect(await screen.findByText('Prayer times will move to London')).toBeTruthy();
    // The API's spelling of the country
    expect(within(screen.getByRole('combobox', { name: 'Country' })).getByText('United Kingdom')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(mockGeocode).not.toHaveBeenCalled();
    expect(outbox.entries[0]!.body).toEqual({ city: 'London', country: 'United Kingdom', latitude: 51.51, longitude: -0.13 });
  });

  it('Use where I am now, refused or not found: says what they can do instead', async () => {
    mockLocate.mockResolvedValue({ ok: false, reason: 'denied' });
    await openProfile();
    await fireEvent.press(screen.getByRole('button', { name: 'Use where I am now' }));
    expect(await screen.findByText('Location is off for Muhasabah')).toBeTruthy();
    expect(screen.getByText('You can choose your city and country above instead, or allow location in your phone’s Settings.')).toBeTruthy();
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'Open phone Settings' }));
    expect(openSettings).toHaveBeenCalled();
    mockLocate.mockResolvedValue({ ok: true, place: { latitude: 1, longitude: 2, city: null, country: null, countryCode: null } });
    await fireEvent.press(screen.getByRole('button', { name: 'Use where I am now' }));
    expect(await screen.findByText('Couldn’t find your location')).toBeTruthy();
    expect(within(screen.getByRole('combobox', { name: 'City' })).getByText('Pune')).toBeTruthy();
  });

  it('Use where I am now that takes too long gives up, Save waits while it looks, and a late fix is dropped', async () => {
    let answer: (r: unknown) => void = () => undefined;
    mockLocate.mockReturnValue(new Promise((r) => (answer = r)));
    await openProfile();
    jest.useFakeTimers();
    try {
      await fireEvent.press(screen.getByRole('button', { name: 'Use where I am now' }));
      expect(screen.getByRole('button', { name: 'Use where I am now' })).toBeBusy();
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
      await act(async () => {
        jest.advanceTimersByTime(LOCATE_WAIT_MS);
      });
    } finally {
      jest.useRealTimers();
    }
    expect(await screen.findByText('Couldn’t find your location')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
    await act(async () => answer({ ok: true, place: { latitude: 51.5, longitude: -0.12, city: 'London', country: 'UK', countryCode: 'GB' } }));
    await settle();
    expect(within(screen.getByRole('combobox', { name: 'City' })).getByText('Pune')).toBeTruthy();
    expect(screen.queryByText(/Prayer times will move/)).toBeNull();
  });

  it('PR-Offline: opens on the account kept on this phone, and saving says it will sync', async () => {
    serve();
    markUnreachable();
    await show(<ProfileScreen />);
    expect(await screen.findByDisplayValue('Āʼishah Rahman')).toBeTruthy();
    expect(usersApi.profile).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Age (optional)'), '30');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(outbox.entries).toHaveLength(1));
    expect(currentToast()).toMatchObject({ message: 'Profile saved · saved on this device, will sync' });
    // Back online: the paused reads go out
    await act(async () => markReachable());
    await settle();
  });

  it('a server waking from its rest: the form opens on the account kept on this phone meanwhile', async () => {
    serve({ profile: 'never' });
    useServerWake.setState({ waking: true });
    try {
      await show(<ProfileScreen />);
      expect(screen.getByDisplayValue('Āʼishah Rahman')).toBeTruthy();
      expect(screen.queryByText('Loading')).toBeNull();
    } finally {
      await act(async () => useServerWake.setState({ waking: false }));
    }
  });

  it('a profile that couldn’t be read opens on the account kept on this phone', async () => {
    await openProfile({ profile: new ApiError(500, 'INTERNAL_SERVER_ERROR', 'Boom') });
    expect(screen.getByDisplayValue('29')).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// SV-* Connection
// ---------------------------------------------------------------------------

function health({ server = true as boolean | Error, data = true as boolean | Error | 'never' } = {}) {
  const s = jest.spyOn(healthApi, 'server');
  if (server instanceof Error) s.mockRejectedValue(server);
  else s.mockResolvedValue({ status: 'ok' });
  const d = jest.spyOn(healthApi, 'data');
  if (data === 'never') d.mockReturnValue(new Promise(() => undefined));
  else if (data instanceof Error) d.mockRejectedValue(data);
  else d.mockResolvedValue({ status: 'ok', database: 'connected' });
  jest.spyOn(outbox, 'retry').mockResolvedValue(undefined as never);
}

describe('Connection', () => {
  // A server that answered just now: nothing left of an earlier test's waking
  beforeEach(() => __resetWakeForTests({ answeredAt: Date.now() }));

  it('SV-Checking then SV-Status: both working, everything synced', async () => {
    health();
    useSyncStatus.setState({ lastSyncedAt: new Date(2026, 11, 14, 16, 42).getTime() });
    await renderScreen(<ConnectionScreen />);
    expect(screen.getByRole('header', { name: 'Connection' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Checking' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Check again' }, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByText('Everything is synced')).toBeTruthy();
    expect(screen.getByText(/^Last synced .*What you log is saved on this device first, then sent to your account\.$/)).toBeTruthy();
    expect(screen.getByText('Muhasabah server')).toBeTruthy();
    expect(screen.getByText('Your saved data')).toBeTruthy();
    expect(screen.getAllByText('Working')).toHaveLength(2);
    expect(outbox.retry).toHaveBeenCalledWith({ parked: true });
  });

  it('Check again asks once more, showing Checking meanwhile', async () => {
    health();
    await renderScreen(<ConnectionScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Check again' }, { timeout: 2000 }));
    expect(screen.getByRole('button', { name: 'Checking' })).toBeTruthy();
    await screen.findByRole('button', { name: 'Check again' }, { timeout: 2000 });
    expect(healthApi.server).toHaveBeenCalledTimes(2);
  });

  it('SV-Database-down: entries waiting, the saved data not reachable since the check', async () => {
    health({ data: new ApiError(503, 'OPERATIONAL_ERROR', 'Service Unavailable') });
    useSyncStatus.setState({ pendingCount: 3, state: 'error' });
    await renderScreen(<ConnectionScreen />);
    // Waiting from the start (a send failed), then why once the check answers
    expect(screen.getByText('Some entries are waiting to sync')).toBeTruthy();
    expect(await screen.findByText('Your saved data can’t be reached right now. Your entries are safe on this device, and they’ll go up by themselves when it’s back.', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByText('Some entries are waiting to sync')).toBeTruthy();
    expect(screen.getByText('Working')).toBeTruthy();
    expect(screen.getByText('Waiting')).toBeTruthy();
    expect(screen.getByText(/^Not reachable since \d{1,2}:\d{2} [AP]M$/)).toBeTruthy();
    expect(screen.queryByText('Everything is synced')).toBeNull();
  });

  it('a server waking from its rest reads as waking up, never an error', async () => {
    health({ server: new ApiError(503, 'SERVER_WAKING', 'The server is still starting') });
    await renderScreen(<ConnectionScreen />);
    expect(await screen.findByText('Waking up', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.getByText('Waking things up')).toBeTruthy();
    expect(screen.queryByText(/wrong/)).toBeNull();
  });

  it('“Waking up” doesn’t stay once the server answers: it looks again, and stops listening when closed', async () => {
    health({ server: new ApiError(503, 'SERVER_WAKING', 'The server is still starting') });
    __resetWakeForTests(); // asleep
    const view = await renderScreen(<ConnectionScreen />);
    expect(await screen.findByText('Waking up', {}, { timeout: 2000 })).toBeTruthy();
    expect(healthApi.server).toHaveBeenCalledTimes(1);

    // Another request gets the server's first answer after its rest
    (healthApi.server as jest.Mock).mockResolvedValue({ status: 'ok' });
    await act(async () => noteServerAnswered());
    await waitFor(() => expect(screen.getAllByText('Working')).toHaveLength(2), { timeout: 2000 });
    expect(screen.queryByText('Waking up')).toBeNull();
    expect(healthApi.server).toHaveBeenCalledTimes(2);
    await screen.findByRole('button', { name: 'Check again' }, { timeout: 2000 });

    await act(async () => view.unmount());
    __resetWakeForTests();
    await act(async () => noteServerAnswered());
    await settle();
    expect(healthApi.server).toHaveBeenCalledTimes(2);
    __resetWakeForTests();
  });

  it('offline: the server can’t be reached, entries are safe', async () => {
    health({ server: new ApiError(0, 'NETWORK_ERROR', 'Network Error') });
    useSyncStatus.setState({ pendingCount: 1 });
    await renderScreen(<ConnectionScreen />);
    expect(await screen.findByText('Some entries are waiting to sync', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.getAllByText('Waiting')).toHaveLength(2);
    expect(outbox.retry).not.toHaveBeenCalled();
  });

  it('SV-Synced: entries sent while it is open end with one toast', async () => {
    health();
    jest.spyOn(http, 'request').mockResolvedValue({ data: { success: true, data: AISHA } } as never);
    setSyncOwnerResolver(() => 'u1');
    for (const age of [30, 31, 32]) outbox.enqueue(saveProfile, { userId: 'u1', body: { age }, before: beforeOf(AISHA) });
    await renderScreen(<ConnectionScreen />);
    await screen.findByRole('button', { name: 'Check again' }, { timeout: 2000 });
    await act(async () => {
      outbox.attach('u1');
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
    });
    await waitFor(() => expect(currentToast()).toMatchObject({ message: 'Everything is synced' }));
  });

  it('a send that failed and waits to try again: the screen says what the Settings row says', async () => {
    serve();
    health();
    // Backing off before the next try, nothing parked yet
    useSyncStatus.setState({ pendingCount: 2, needsAttention: 0, state: 'error' });
    const hub = await renderScreen(<SettingsHubScreen />);
    await settle();
    expect(screen.getByText('Some entries are waiting to sync')).toBeTruthy();
    await act(async () => hub.unmount());
    await renderScreen(<ConnectionScreen />);
    await screen.findByRole('button', { name: 'Check again' }, { timeout: 2000 });
    expect(screen.getByText('Some entries are waiting to sync')).toBeTruthy();
    expect(screen.queryByText('Syncing your entries')).toBeNull();
  });

  it('warns when waiting entries are only in memory', async () => {
    health();
    useSyncStatus.setState({ pendingCount: 1, storedOnDevice: false });
    await renderScreen(<ConnectionScreen />);
    expect(screen.getByText('Keep Muhasabah open for now')).toBeTruthy();
    await screen.findByRole('button', { name: 'Check again' }, { timeout: 2000 });
  });
});

void queryClient;
