import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { CompassHandlers, Reading } from '@/services/compass';
import type { Access, Here } from '@/services/here';
import { useAuthStore } from '@/store/auth';
import { ThemeProvider } from '@/theme';
import { haptics } from '@/utils/haptics';
import { QiblaScreen } from '../ui/QiblaScreen';

const mockPhone = {
  needsPermission: true,
  has: true,
  access: 'ask' as Access,
  afterAsking: 'granted' as Access,
  here: { latitude: 18.52, longitude: 73.86, metres: 50 } as Here | null,
  exact: null as Here | null,
  handlers: null as CompassHandlers | null,
  starts: [] as object[],
  stops: 0,
  slow: 0,
};
const mockPush = jest.fn();
jest.mock('@/services/compass', () => ({
  get COMPASS_NEEDS_PERMISSION() { return mockPhone.needsPermission; },
  get HAS_COMPASS() { return mockPhone.has; },
  startCompass: (place: object, handlers: CompassHandlers) => {
    mockPhone.handlers = handlers;
    mockPhone.starts.push(place);
    return () => { mockPhone.stops++; mockPhone.handlers = null; };
  },
}));
jest.mock('@/services/here', () => ({
  accessNow: async () => mockPhone.access,
  askAccess: async () => (mockPhone.access = mockPhone.afterAsking),
  whereAmI: async (exact?: boolean) => {
    if (mockPhone.slow) await new Promise((r) => setTimeout(r, mockPhone.slow));
    return exact ? mockPhone.exact : mockPhone.here;
  },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), router: { canGoBack: () => true, back: jest.fn() }, useFocusEffect: (f: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(f, [f]) }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});

const facing = jest.spyOn(haptics, 'facing').mockImplementation(() => undefined);
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Object.assign(mockPhone, { needsPermission: true, has: true, access: 'granted', afterAsking: 'granted', here: { latitude: 18.52, longitude: 73.86, metres: 50 }, exact: null, handlers: null, starts: [], stops: 0, slow: 0 });
  useAuthStore.setState({ status: 'signedIn', user: { city: 'Pune', latitude: 18.52, longitude: 73.86 } as never });
});
afterEach(() => jest.useRealTimers());

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const pass = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
async function open() {
  await render(<SafeAreaProvider initialMetrics={METRICS}><ThemeProvider override="light"><QiblaScreen /></ThemeProvider></SafeAreaProvider>);
  await pass(1);
}
const point = (heading: number, weak = false) => act(async () => mockPhone.handlers!.onReading({ heading, weak } satisfies Reading));
const shows = (...words: (string | RegExp)[]) => words.forEach((w) => expect(screen.getByText(w, { includeHiddenElements: true })).toBeTruthy());
const hides = (...words: (string | RegExp)[]) => words.forEach((w) => expect(screen.queryByText(w, { includeHiddenElements: true })).toBeNull());

it('turns someone to the Qibla: which way, how far, and a tick in the hand once', async () => {
  await open();
  expect(mockPhone.starts).toEqual([{ latitude: 18.52, longitude: 73.86 }]);
  shows('Hold the phone flat', 'From where you are', '281°, a little north of west');
  await point(236);
  shows('Turn right', 'Until the arch is at the top', '45°', 'to go', 'N', 'W');
  expect(screen.getByLabelText('Turn right. 45 degrees to go')).toBeTruthy();
  expect(facing).not.toHaveBeenCalled();
  await point(280);
  shows('You’re facing the Qibla');
  hides('to go');
  await point(287);
  await point(279);
  expect(facing).toHaveBeenCalledTimes(1);
  await point(300);
  shows('Turn left', '19°');
  expect(announce.mock.calls.map(([w]) => w)).toEqual(['Turn right', 'You’re facing the Qibla', 'Turn left']);
});

it('a weak compass gives no direction to turn, and never says someone is facing it', async () => {
  await open();
  await point(281, true);
  shows('The compass is weak here', 'Move away from metal, then turn your phone in a figure of eight', '281°, a little north of west', 'You can also use this direction with a map or another compass.');
  hides('N', 'W', 'to go', 'You’re facing the Qibla');
  expect(facing).not.toHaveBeenCalled();
  // Mended for good, not for a moment
  await point(281);
  shows('The compass is weak here');
  await pass(400);
  await point(281, true);
  await pass(2000);
  shows('The compass is weak here');
  await point(281);
  await pass(1100);
  await point(281);
  shows('You’re facing the Qibla');
  expect(facing).toHaveBeenCalledTimes(1);
  // And one bad moment doesn't take it away, but gives no tick either
  await point(200, true);
  shows('You’re facing the Qibla');
  await pass(1100);
  shows('The compass is weak here');
});

it('without the location an iPhone has no compass: degrees, words and one press', async () => {
  mockPhone.access = 'ask';
  await open();
  expect(mockPhone.starts).toEqual([]);
  shows('From Pune, your saved city', '281°', 'A little north of west', 'Face north, then turn left until you’re almost facing west. Stop a little before it.', 'To turn with your phone, the compass needs your location. It stays on this phone.');
  expect(screen.queryByTestId('qibla-dial', { includeHiddenElements: true })).toBeNull();
  await fireEvent.press(screen.getByText('Use my location'));
  await pass(1);
  await point(236);
  shows('Turn right', 'From where you are');
});

it('refused for good, it says where to change that', async () => {
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined as never);
  mockPhone.access = 'settings';
  await open();
  shows(/isn’t allowed to use it/, '281°');
  await fireEvent.press(screen.getByText('Open settings'));
  expect(settings).toHaveBeenCalledTimes(1);
});

it('Android turns with the phone from the saved city, and offers the phone’s own place', async () => {
  Object.assign(mockPhone, { needsPermission: false, access: 'ask' });
  await open();
  await point(300);
  shows('Turn left', 'From Pune, your saved city', 'Use my location');
});

it('a phone without a compass, or with one that says nothing, gives the words', async () => {
  await open();
  await act(async () => mockPhone.handlers!.onNone());
  shows('281°', 'A little north of west', /has no compass/);
  await screen.unmount();
  await open();
  await pass(6100);
  shows('281°', /The compass isn’t answering/);
  // It goes on listening
  await point(281);
  shows('You’re facing the Qibla');
});

it('close to the Kaaba a saved city gives no direction, and the phone’s own place does', async () => {
  useAuthStore.setState({ user: { city: 'Jeddah', latitude: 21.54, longitude: 39.17 } as never });
  mockPhone.access = 'ask';
  mockPhone.here = { latitude: 21.54, longitude: 39.17, metres: 100 };
  await open();
  shows('You’re close to the Kaaba', /a saved city isn’t exact enough/);
  hides(/°/);
  await fireEvent.press(screen.getByText('Use my location'));
  await pass(1);
  await point(101);
  shows('You’re facing the Qibla');
});

it('beside it, it asks for the best the phone has, and else says to follow the people there', async () => {
  mockPhone.here = { latitude: 21.4233, longitude: 39.8262, metres: 800 };
  await open();
  shows('You’re close to the Kaaba', /Follow the signs and the people around you/, 'Try again');
  mockPhone.exact = { latitude: 21.4205, longitude: 39.8262, metres: 8 };
  await fireEvent.press(screen.getByText('Try again'));
  await pass(1);
  await point(0);
  shows('You’re facing the Qibla');
});

it('a place known only to a country or worse is no place: never "close to the Kaaba"', async () => {
  mockPhone.has = false;
  mockPhone.here = mockPhone.exact = { latitude: 20, longitude: 77, metres: 900_000 };
  await open();
  hides('You’re close to the Kaaba', 'From where you are');
  shows('From Pune, your saved city', '281°', /couldn’t tell exactly where it is/, 'Try again');
});

it('a phone that takes its time: the saved city turns meanwhile, and says so', async () => {
  Object.assign(mockPhone, { slow: 9000, here: { latitude: 51.5, longitude: -0.12, metres: 50 } });
  await open();
  await pass(1000);
  hides(/Pune/, '281°');
  await pass(1500);
  shows('From Pune, until your phone finds you', '281°, a little north of west');
  await point(236);
  shows('Turn right');
  await pass(7000);
  shows('From where you are', /^119°/);
  hides(/Pune/);
});

it('with no place at all it asks for one', async () => {
  useAuthStore.setState({ user: { city: null, latitude: null, longitude: null } as never });
  mockPhone.access = 'ask';
  await open();
  shows('Which way depends on where you are', 'Use my location');
  await fireEvent.press(screen.getByText('Add your city'));
  expect(mockPush).toHaveBeenCalledWith('/settings/profile');
});

it('stops the compass when it closes', async () => {
  await open();
  await screen.unmount();
  expect([mockPhone.starts.length, mockPhone.stops]).toEqual([1, 1]);
});

it('without an account it asks the phone, and never for a city', async () => {
  useAuthStore.setState({ status: 'signedOut', user: null });
  mockPhone.access = 'ask';
  await open();
  shows('Which way depends on where you are', 'Use my location');
  hides('Add your city');
  await fireEvent.press(screen.getByText('Use my location'));
  await pass(1);
  shows('From where you are', '281°, a little north of west');
});
