/**
 * Native modules the smoke suite stands in for, as the screen tests do.
 * Import this first in a smoke test file, before anything from the app.
 */
import 'react-native-gesture-handler/jestSetup';
// expo-router's own test mocks: reanimated and expo-linking
import 'expo-router/build/testing-library/mocks';

// Every test here opens the whole app. The first ones of a file wait for it to be read, which takes a slow computer more
// than jest's 5 seconds (SMOKE_TEST_TIMEOUT_MS in walk.tsx, for tests that name it)
jest.setTimeout(15_000);

// The keychain and MMKV, in memory
jest.mock('@/services/secure-storage', () => {
  const store = new Map<string, string>();
  return {
    secureStorage: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => void store.set(k, v),
      remove: async (k: string) => void store.delete(k),
    },
  };
});
// MMKV in memory, wiped between tests (app.tsx tearDown), so what one test saved on the device never reaches the next
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  const maps: Map<string, string>[] = [];
  return {
    ...actual,
    createKeyValueStorage: () => {
      const map = new Map<string, string>();
      maps.push(map);
      return { persistent: false, getString: (k: string) => map.get(k), set: (k: string, v: string) => void map.set(k, v), remove: (k: string) => void map.delete(k), keys: () => [...map.keys()], clear: (keep: string[] = []) => map.forEach((_, k) => void (keep.includes(k) || map.delete(k))) };
    },
    __wipeForTests: () => maps.forEach((m) => m.clear()),
  };
});
// The phone's own part of reminders, allowed and with nothing answered
jest.mock('../../../modules/reminders', () => ({
  native: {
    addListener: () => ({ remove: () => undefined }),
    setPlan: async () => undefined,
    engaged: async () => undefined,
    takeTaps: async () => '[]',
    ackTaps: async () => undefined,
    clear: async () => undefined,
    status: async () => ({ allowed: true, late: 0, next: null }),
    openNotificationSettings: async () => undefined,
    openBatterySettings: async () => undefined,
    openAlarmSettings: async () => undefined,
    requestPermission: async () => true,
  },
}));
// Where the phone is and its compass: not asked yet, and refused when it is (the Qibla has tests of its own with both)
jest.mock('expo-location', () => {
  const access = (canAskAgain: boolean) => async () => ({ status: canAskAgain ? 'undetermined' : 'denied', granted: false, canAskAgain });
  return {
    Accuracy: { Low: 2, Balanced: 3, Highest: 5 },
    getForegroundPermissionsAsync: access(true),
    requestForegroundPermissionsAsync: access(false),
    hasServicesEnabledAsync: async () => true,
    getLastKnownPositionAsync: async () => null,
    getCurrentPositionAsync: async () => Promise.reject(new Error('Not allowed')),
    watchHeadingAsync: async () => Promise.reject(new Error('Not allowed')),
  };
});
// The phone's light or dark setting: light, until a test turns it (scheme.ts)
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => {
  const { useSyncExternalStore } = jest.requireActual('react');
  let scheme = 'light';
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
  return {
    __esModule: true,
    default: function useColorScheme() {
      return useSyncExternalStore(subscribe, () => scheme);
    },
    turn: (next: string) => {
      scheme = next;
      listeners.forEach((l) => l());
    },
  };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
// SMOKE_GLASS=1 runs the whole suite as an iPhone on iOS 26 (Apple's own tab bar and sheets);
// the CI job "smoke-ios-glass" does. glass.test.tsx sets it per test instead.
if (process.env.SMOKE_GLASS === '1') {
  jest.mock('@/theme/system-glass', () => ({ ...jest.requireActual('@/theme/system-glass'), usesSystemGlass: () => true }));
}
// Fonts count as loaded, so the root layout draws at once
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
// The Loader's endless trace never settles under Jest: a still stand-in with the same words (as in the screen tests)
jest.mock('@/components/ui/Loader', () => {
  const { Text } = jest.requireActual('react-native');
  return { Loader: ({ label }: { label?: string }) => <Text accessibilityRole="progressbar">{label}</Text> };
});
