/**
 * What the web tests stand in for. Import first in a `*.web.test.tsx` file.
 * Storage is the real web storage (jsdom's localStorage and sessionStorage).
 */
import 'expo-router/build/testing-library/mocks';

jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/components/ui/Loader', () => {
  const { Text } = jest.requireActual('react-native');
  return { Loader: ({ label }: { label?: string }) => <Text accessibilityRole="progressbar">{label}</Text> };
});
