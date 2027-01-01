import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '@/api/errors';
import { prayerTimesApi } from '@/api/prayer-times';
import { referenceApi } from '@/api/users';
import { localDay } from '@/features/today/date';
import { CONFIG, currentToast, renderScreen, resetScreenState, signIn, TIMES } from '@/features/today/test-utils';
import { outbox } from '@/sync';
import { markUnreachable } from '@/sync/connection';
import { AdjustScreen } from '../AdjustScreen';
import { timesCache } from '../device-cache';
import { MethodScreen } from '../MethodScreen';
import { PrayerTimesScreen } from '../PrayerTimesScreen';
import { LOAD_ERROR_COPY } from '@/features/shared/LoadError';
import { WAKING_NOTICE } from '@/features/shared/server-waking';

jest.mock('expo-router', () => {
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismissTo: jest.fn() };
  return { router, useRouter: () => router };
});
const mockRouter = (jest.requireMock('expo-router') as { router: Record<string, jest.Mock> }).router;
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@expo-google-fonts/amiri', () => ({ Amiri_400Regular: 1 }));
jest.mock('@expo-google-fonts/figtree', () => ({ Figtree_400Regular: 1, Figtree_500Medium: 1, Figtree_600SemiBold: 1 }));
jest.mock('@expo-google-fonts/newsreader', () => ({ Newsreader_400Regular: 1, Newsreader_400Regular_Italic: 1, Newsreader_500Medium: 1 }));
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), land: jest.fn(), pass: jest.fn(), selection: jest.fn(), success: jest.fn() } }));
// The Loader's endless trace never settles under Jest: a still stand-in with the same words
jest.mock('@/components/ui/Loader', () => {
  const { Text } = jest.requireActual('react-native');
  return { Loader: ({ label }: { label?: string }) => <Text accessibilityRole="progressbar">{label}</Text> };
});

const MANUAL = {
  ...CONFIG,
  calculationMode: 'MANUAL' as const,
  apiMethod: null,
  manualFajr: '05:12',
  manualZuhr: '12:40',
  manualAsr: '16:05',
  manualMaghrib: '18:20',
  manualIsha: '19:45',
};

function mockApi({ config = CONFIG as unknown, times = TIMES as unknown } = {}) {
  jest.spyOn(referenceApi, 'countries').mockResolvedValue([{ code: 'IN', name: 'India' }] as never);
  const c = jest.spyOn(prayerTimesApi, 'config');
  if (config instanceof Error) c.mockRejectedValue(config);
  else c.mockResolvedValue(config as typeof CONFIG);
  const t = jest.spyOn(prayerTimesApi, 'today');
  if (times instanceof Error) t.mockRejectedValue(times);
  else t.mockResolvedValue(times as typeof TIMES);
}

beforeEach(() => signIn());
afterEach(async () => {
  // Lets the query cache's batched notifications land inside act before the next test
  await act(async () => await new Promise((r) => setTimeout(r, 0)));
  resetScreenState();
  timesCache.clear();
  jest.restoreAllMocks();
  for (const f of Object.values(mockRouter)) if (jest.isMockFunction(f)) f.mockClear();
});

describe('Prayer times settings', () => {
  it('PT-Settings: today’s times with adjustments, method, location and the adjust row', async () => {
    mockApi();
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Today in Pune')).toBeTruthy();
    expect(screen.getByLabelText('Fajr 5:38 AM, adjusted +2 minutes')).toBeTruthy();
    expect(screen.getByText('Calculated · updated at 6:02 AM · pull down to update')).toBeTruthy();
    expect(screen.getByText('University of Islamic Sciences, Karachi')).toBeTruthy();
    expect(screen.getByText('Pune, India')).toBeTruthy();
    expect(screen.getByText('2 adjusted')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Adjust each prayer')));
    expect(mockRouter.push).toHaveBeenCalledWith('/prayer-times/adjust');
  });

  it('PT-Refreshing: pulling down asks for fresh times and shows “Updating times” meanwhile', async () => {
    mockApi();
    let release = () => undefined as void;
    const refresh = jest.spyOn(prayerTimesApi, 'refresh').mockImplementation(
      () => new Promise((resolve) => (release = () => resolve({ ...TIMES, fajr: '05:40' })))
    );
    await renderScreen(<PrayerTimesScreen />);
    await screen.findByText('Today in Pune');
    const pull = screen.container.queryAll((n) => n.type === 'RCTRefreshControl')[0]!;
    await act(async () => fireEvent(pull, 'refresh'));
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByText('Updating times')).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByLabelText('Fajr 5:40 AM, adjusted +2 minutes')).toBeTruthy();
    expect(screen.queryByText('Updating times')).toBeNull();
  });

  it('PT-Service-down: keeps the times from this device with a neutral Notice', async () => {
    // Saved on this device ten minutes ago, so the screen asks again
    timesCache.set({ ...TIMES, date: localDay() }, Date.now() - 10 * 60_000);
    mockApi({ times: new ApiError(503, 'SERVICE_UNAVAILABLE', 'Down') });
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Couldn’t update prayer times')).toBeTruthy();
    expect(screen.getByText('Showing the times worked out at 6:02 AM today. They’ll update by themselves.')).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.getByLabelText('Fajr 5:38 AM, adjusted +2 minutes')).toBeTruthy();
  });

  it('a server still waking with no times on the device reads calm, not as the service being down', async () => {
    mockApi({ times: new ApiError(503, 'SERVER_WAKING', 'The server is still starting') });
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText(WAKING_NOTICE.title, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText(LOAD_ERROR_COPY.waking)).toBeTruthy();
    expect(screen.queryByText('Couldn’t update prayer times')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('PT-Not-set: the empty state leads to the onboarding step', async () => {
    mockApi({ config: new ApiError(404, 'NOT_FOUND', 'Not configured'), times: new ApiError(404, 'NOT_FOUND', '') });
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Your prayer times aren’t set up yet')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Set up prayer times')));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/prayer');
  });

  it('PT-No-location: add a city, or enter times by hand', async () => {
    signIn({ latitude: null, longitude: null } as never);
    mockApi({ times: new ApiError(400, 'VALIDATION_ERROR', 'No location') });
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Add your city to calculate times')).toBeTruthy();
    expect(screen.getByText('Calculated times depend on where you are. Your city is used for prayer times and the Qibla, and nothing else.')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Enter times by hand instead')));
    expect(await screen.findByText('Your masjid’s times')).toBeTruthy();
    expect(screen.getByText('Five times to go')).toBeTruthy();
    // Nothing is sent until all five are in
    expect(outbox.pendingCount).toBe(0);
  });

  it('PT-Manual: the five times, no adjusting, and an edit sends all five', async () => {
    mockApi({ config: MANUAL, times: { ...TIMES, fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45', source: 'MANUAL' } });
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Your masjid’s times')).toBeTruthy();
    expect(screen.getByText('Adjusting isn’t needed here')).toBeTruthy();
    expect(screen.queryByText('Today in Pune')).toBeNull();
    await act(async () => fireEvent.press(screen.getByText('7:45 PM')));
    expect(await screen.findByText('Isha time')).toBeTruthy();
    await act(async () => fireEvent(screen.getAllByLabelText('Isha time').at(-1)!, 'onChange', { nativeEvent: { timestamp: new Date(2026, 11, 14, 19, 50).getTime() } }));
    await act(async () => fireEvent.press(screen.getByText('Save Isha time')));
    await waitFor(() => expect(outbox.entries.at(-1)).toBeDefined());
    expect(outbox.entries.at(-1)).toMatchObject({
      method: 'PUT',
      path: '/prayer-times/config',
      body: { calculationMode: 'MANUAL', manualTimes: { fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:50' } },
    });
  });

  it('PT-Manual: a time out of order says so on its field and nothing is sent (review note 4)', async () => {
    mockApi({ config: MANUAL, times: { ...TIMES, fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45', source: 'MANUAL' } });
    await renderScreen(<PrayerTimesScreen />);
    await screen.findByText('Your masjid’s times');
    // "8:00" meant as 8 pm
    await act(async () => fireEvent.press(screen.getByText('7:45 PM')));
    await act(async () => fireEvent(screen.getAllByLabelText('Isha time').at(-1)!, 'onChange', { nativeEvent: { timestamp: new Date(2026, 11, 14, 8, 0).getTime() } }));
    await act(async () => fireEvent.press(screen.getByText('Save Isha time')));
    expect(await screen.findByText('Isha needs to be after Maghrib')).toBeTruthy();
    expect(screen.getByText('8:00 AM')).toBeTruthy();
    expect(outbox.pendingCount).toBe(0);
    // Fixed: all five go
    await act(async () => fireEvent.press(screen.getByText('8:00 AM')));
    await act(async () => fireEvent(screen.getAllByLabelText('Isha time').at(-1)!, 'onChange', { nativeEvent: { timestamp: new Date(2026, 11, 14, 20, 0).getTime() } }));
    await act(async () => fireEvent.press(screen.getByText('Save Isha time')));
    await waitFor(() => expect(outbox.pendingCount).toBe(1));
    expect(outbox.entries.at(-1)).toMatchObject({ body: { manualTimes: { isha: '20:00' } } });
    expect(screen.queryByText('Isha needs to be after Maghrib')).toBeNull();
  });

  it('PT-Manual-incomplete: the missing field says so and nothing is sent', async () => {
    mockApi({ config: { ...MANUAL, manualIsha: null }, times: new ApiError(400, 'VALIDATION_ERROR', 'Incomplete') });
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Add Isha to finish')).toBeTruthy();
    expect(screen.getByText('One time to go')).toBeTruthy();
    expect(screen.getByText('Today will show your prayer times once all five are in.')).toBeTruthy();
    expect(outbox.pendingCount).toBe(0);
  });

  it('switching to Calculated sends the mode with the suggested method', async () => {
    mockApi({ config: MANUAL, times: { ...TIMES, source: 'MANUAL' } });
    await renderScreen(<PrayerTimesScreen />);
    await screen.findByText('Your masjid’s times');
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: 'Calculate for me' })));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/prayer-times/config', body: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI' } });
  });
});

describe('Prayer times offline (review note 2)', () => {
  const skeleton = () => screen.queryByLabelText('Loading today’s prayer times');
  const wait = (ms: number) => act(async () => await new Promise((r) => setTimeout(r, ms)));

  it('calculated: shows the times this device has, never a skeleton that waits for the network', async () => {
    timesCache.set({ ...TIMES, date: localDay() });
    mockApi();
    markUnreachable();
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Today in Pune')).toBeTruthy();
    expect(screen.getByLabelText('Fajr 5:38 AM')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Calculate for me' }).props.accessibilityState).toMatchObject({ checked: true });
    await wait(500);
    expect(skeleton()).toBeNull();
    expect(prayerTimesApi.config).not.toHaveBeenCalled();
  });

  it('by hand: shows the hand-entered times this device has', async () => {
    timesCache.set({ ...TIMES, date: localDay(), fajr: '05:12', zuhr: '12:40', asr: '16:05', maghrib: '18:20', isha: '19:45', source: 'MANUAL' });
    mockApi();
    markUnreachable();
    await renderScreen(<PrayerTimesScreen />);
    expect(await screen.findByText('Your masjid’s times')).toBeTruthy();
    expect(screen.getByText('7:45 PM')).toBeTruthy();
    expect(screen.getByText('Adjusting isn’t needed here')).toBeTruthy();
  });

  it('nothing on the device: the calm Notice with Try again, not an endless skeleton', async () => {
    mockApi();
    markUnreachable();
    await renderScreen(<PrayerTimesScreen />);
    await wait(500);
    expect(screen.getByText('Couldn’t load prayer times')).toBeTruthy();
    expect(screen.getByText(LOAD_ERROR_COPY.offline)).toBeTruthy();
    expect(skeleton()).toBeNull();
  });
});

describe('Calculation method', () => {
  it('PT-Method: the suggested one first; choosing saves at once', async () => {
    mockApi();
    await renderScreen(<MethodScreen />);
    // Suggested for the profile's country (India)
    await waitFor(() => expect(screen.getAllByRole('radio')[0]).toHaveAccessibleName(/Karachi.*Suggested/));
    // The saved method is ticked once the settings have loaded
    await waitFor(() => expect(screen.getAllByRole('radio')[0]).toBeChecked());
    await act(async () => fireEvent.press(screen.getByRole('radio', { name: /Muslim World League/ })));
    expect(outbox.entries.at(-1)).toMatchObject({ method: 'PUT', path: '/prayer-times/config', body: { calculationMode: 'AUTOMATIC', apiMethod: 'MWL' } });
  });
});

describe('Adjust each prayer', () => {
  it('PT-Adjust and PT-Adjust-saved: −/+ by a minute, calculated → new, Save with a toast', async () => {
    mockApi();
    await renderScreen(<AdjustScreen />);
    expect(await screen.findByText('Calculated 5:36 AM · now 5:38 AM')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Fajr, one minute later' })));
    expect(screen.getByText('Calculated 5:36 AM · now 5:39 AM')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText('Save adjustments')));
    expect(outbox.entries.at(-1)).toMatchObject({
      method: 'PATCH',
      path: '/prayer-times/adjustments',
      body: { fajrAdjustment: 3, zuhrAdjustment: 0, asrAdjustment: 0, maghribAdjustment: 0, ishaAdjustment: 10 },
    });
    expect(currentToast()?.message).toBe('Adjustments saved. Today’s times are updated.');
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('+ stops at +15; Reset puts all five back to the calculated times', async () => {
    mockApi({ config: { ...CONFIG, ishaAdjustment: 15 } });
    await renderScreen(<AdjustScreen />);
    await screen.findByText('Calculated 5:36 AM · now 5:38 AM');
    expect(screen.getByRole('button', { name: 'Isha, one minute later' })).toBeDisabled();
    await act(async () => fireEvent.press(screen.getByText('Reset all to calculated times')));
    expect(screen.getByText('5:36 AM')).toBeTruthy();
    expect(screen.queryByText(/now/)).toBeNull();
  });
});
