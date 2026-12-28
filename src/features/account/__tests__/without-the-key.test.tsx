import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { http } from '@/api/client';
import DeleteIntro from '@/app/(app)/account/delete';
import DeleteCode from '@/app/(app)/account/delete/code';
import Devices from '@/app/(app)/account/devices';
import EmailCode from '@/app/(app)/account/email-code';
import Unlock from '@/app/unlock';
import { toast } from '@/components/ui/Toast';
import { currentToast, renderScreen } from '@/features/today/test-utils';
import { ACCOUNT, Device } from '@/ledger/__testutils__/device';
import type { Keep } from '@/ledger/keep';
import { useAuthStore } from '@/store/auth';
import { tokenStore } from '@/services/tokens';
import { FakeBackend } from '@/vault/__testutils__/backend';
import { useEmailChangeStore } from '../email-change';

/**
 * Deleting the account and changing its email: the screens, with what may
 * leave the device checked as in the real app, over a made-up server that
 * does either at once only when it is shown the key. `e2e/vault.e2e.test.ts`
 * has the same requests against the real one.
 */
const mockHere: { keep: Keep | null } = { keep: null };
jest.mock('@/ledger/here', () => ({
  onRecords: () => () => undefined,
  watchKeep: () => undefined,
  keep: new Proxy({}, {
    get: (_, name: string) => {
      const { keep } = mockHere;
      const value = (keep as unknown as Record<string, unknown>)[name];
      return typeof value === 'function' && name !== 'state' ? (value as (...a: unknown[]) => unknown).bind(keep) : value;
    },
  }),
}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismissTo: jest.fn() };
  return { router, useRouter: () => router, useFocusEffect: () => undefined, usePathname: () => '/account', Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text> };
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
jest.mock('@/utils/haptics', () => ({ haptics: { light: jest.fn(), selection: jest.fn(), success: jest.fn() } }));

const NEW = 'second@example.org';
let backend: FakeBackend;
let phone: Device;
beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  toast.hide();
  mockRouter.replace!.mockClear();
  backend = new FakeBackend(ACCOUNT.email, 'Quiet-dawn24');
  http.defaults.adapter = backend.adapter;
  await tokenStore.set({ accessToken: 'access', refreshToken: 'refresh' });
  useAuthStore.setState({ status: 'signedIn', user: { ...ACCOUNT, isOnboarded: true, displayName: 'Zubaydah' } as never });
  phone = await new Device(backend.account).open();
  // They were shown a code, and nobody knows whether they still have it
  await phone.keep.codeSaved();
  await phone.add('my one');
  await phone.keep.send();
  mockHere.keep = phone.keep;
});
afterEach(() => jest.useRealTimers());

const { setTimeout: later } = jest.requireActual<typeof import('node:timers')>('node:timers');
const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(100);
    await new Promise((resolve) => later(resolve, 5));
  });
async function find(text: string | RegExp) {
  for (let n = 0; ; n++) {
    const found = screen.queryByText(text);
    if (found) return found;
    if (n > 60) return screen.getByText(text);
    await settle();
  }
}
/** A device that started again, because nobody had the code. */
const withoutTheKey = async () => {
  const device = await new Device(backend.account).open();
  await device.keep.startAgain();
  mockHere.keep = device.keep;
};
const typeCode = async (label: string, button: string) => {
  await fireEvent.changeText(screen.getByLabelText(label), '123456');
  await settle();
  const press = screen.queryByText(button);
  if (press) await fireEvent.press(press);
  for (let n = 0; n < 5; n++) await settle();
};
const sent = (path: string) => backend.sent.find((r) => r.url.endsWith(path))!;

it('deletes at once on a device with the key', async () => {
  await renderScreen(<DeleteCode />);
  await find(/no grace period/);
  await typeCode('Code from your email', 'Delete my account permanently');
  expect(sent('/delete-account/confirm').headers).toMatchObject({ 'Vault-Write-Token': await phone.keep.proof() });
  expect(backend.deleted).toBe(true);
  expect(mockRouter.replace).toHaveBeenCalledWith('/goodbye');
});

it('without the key it says so before, and the day after, and forgets nothing', async () => {
  await withoutTheKey();
  const intro = await renderScreen(<DeleteIntro />);
  await find(/delete your account 14 days later/);
  await intro.unmount();
  await renderScreen(<DeleteCode />);
  await find('It will wait 14 days');
  expect(screen.queryByText(/no grace period/)).toBeNull();
  await typeCode('Code from your email', 'Delete my account permanently');
  await find('Your account will be deleted on 6 January');
  expect(sent('/delete-account/confirm').headers['Vault-Write-Token']).toBeUndefined();
  expect(backend.deleted).toBe(false);
  expect(mockRouter.replace).not.toHaveBeenCalledWith('/goodbye');
  expect(useAuthStore.getState().status).toBe('signedIn');
});

it('changes the email at once with the key, and shows the new one', async () => {
  useEmailChangeStore.getState().set({ newEmail: NEW, password: 'Quiet-dawn24' });
  await renderScreen(<EmailCode />);
  await typeCode('Code from your new email', 'Confirm new email');
  expect(sent('/users/email/confirm').headers).toMatchObject({ 'Vault-Write-Token': await phone.keep.proof() });
  expect(currentToast()?.message).toMatch(`Your email is now ${NEW}`);
  expect(useAuthStore.getState()).toMatchObject({ lastEmail: NEW, user: { email: NEW, displayName: 'Zubaydah' } });
});

it('without the key the old email counts until the day it says', async () => {
  await withoutTheKey();
  useEmailChangeStore.getState().set({ newEmail: NEW, password: 'Quiet-dawn24' });
  await renderScreen(<EmailCode />);
  await typeCode('Code from your new email', 'Confirm new email');
  await find('Your email changes on 6 January');
  expect(useAuthStore.getState().user?.email).toBe(ACCOUNT.email);
  expect(currentToast()).toBeFalsy();
});

it('a key that was replaced meanwhile: nothing happens, and it says what to do', async () => {
  const token = jest.spyOn(phone.keep, 'proof').mockResolvedValue(Buffer.alloc(32, 7).toString('base64'));
  await renderScreen(<DeleteCode />);
  await typeCode('Code from your email', 'Delete my account permanently');
  await find('Your recovery code was changed on another device');
  expect(token).toHaveBeenCalled();
  expect(backend.deleted).toBe(false);
});

// ── Signing out makes the device forget the key, so each way asks about the code first ──
const CODE_FIRST = 'Do you still have your recovery code?';
const tap = async (label: string) => {
  const found = screen.getAllByText(label);
  await fireEvent.press(found[found.length - 1]!);
  for (let n = 0; n < 5; n++) await settle();
};

it('"Sign out instead" asks about the code first', async () => {
  await renderScreen(<DeleteIntro />);
  await find('Just need a break?');
  await tap('Sign out instead');
  await find(CODE_FIRST);
  expect(useAuthStore.getState().status).toBe('signedIn');
  expect(await phone.keep.proof()).toBeDefined();
  await tap('Sign out');
  expect(useAuthStore.getState().status).toBe('signedOut');
});

it('"Sign out everywhere" asks too, and then does it', async () => {
  await renderScreen(<Devices />);
  await tap('Sign out everywhere');
  await find(CODE_FIRST);
  expect(backend.signedOut).toBe(false);
  await tap('Sign out everywhere');
  expect(backend.signedOut).toBe(true);
  expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', signedOutReason: 'everywhere' });
});

it('"Sign out everywhere" without internet signs nobody out, and says why', async () => {
  await renderScreen(<Devices />);
  await tap('Sign out everywhere');
  backend.offline = true;
  await tap('Sign out everywhere');
  await find('Couldn’t reach Muhasabah');
  expect(useAuthStore.getState().status).toBe('signedIn');
});

it('a device whose entries are still arriving has the key already, so it asks', async () => {
  phone.keep.state.setState({ standing: 'arriving' });
  await renderScreen(<Unlock />);
  await find('Bringing your entries here');
  await tap('Sign out');
  await find(CODE_FIRST);
  expect(useAuthStore.getState().status).toBe('signedIn');
});

it('while a new code gets ready it says that only the old one counts', async () => {
  phone.keep.state.setState({ changingKey: true, waiting: 2 });
  await renderScreen(<DeleteIntro />);
  await tap('Sign out instead');
  await find(/only your old code opens your entries/);
  await find('2 changes are only on this device');
});
