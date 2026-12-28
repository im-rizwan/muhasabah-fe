import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import Goodbye from '@/app/goodbye';
import { renderScreen } from '@/features/today/test-utils';
import { useAuthStore } from '@/store/auth';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('@/services/kv-storage', () => {
  const actual = jest.requireActual('@/services/kv-storage');
  return { ...actual, createKeyValueStorage: () => actual.memoryStorage() };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));

it('says that everything is gone from this device only when it is', async () => {
  const forgetAccount = jest.fn().mockRejectedValueOnce(new Error('Could not delete the item from SecureStore')).mockResolvedValue(undefined);
  useAuthStore.setState({ forgetAccount });
  await renderScreen(<Goodbye />);
  await act(async () => undefined);
  expect(screen.getByText('Your account has been deleted')).toBeTruthy();
  expect(screen.getByText(/gone from our server\. This device couldn’t remove everything/)).toBeTruthy();
  expect(screen.queryByText(/and from this device/)).toBeNull();
  // What it can't take along is said either way
  expect(screen.getByText(/backups go within 8 days/)).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Try again' })));
  expect(forgetAccount).toHaveBeenCalledTimes(2);
  expect(screen.getByText(/gone from our server and from this device/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

it('doesn’t say that anything is gone from this device while it is still being removed', async () => {
  let done!: () => void;
  useAuthStore.setState({ forgetAccount: () => new Promise<void>((r) => (done = r)) });
  await renderScreen(<Goodbye />);
  expect(screen.getByText(/being removed from this device now/)).toBeTruthy();
  expect(screen.queryByText(/and from this device/)).toBeNull();
  await act(async () => done());
  expect(screen.getByText(/gone from our server and from this device/)).toBeTruthy();
});
