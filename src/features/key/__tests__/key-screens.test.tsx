import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import Unlock from '@/app/unlock';
import { toast } from '@/components/ui/Toast';
import { currentToast, renderScreen } from '@/features/today/test-utils';
import { ACCOUNT, clock, DAY_MS, Device } from '@/ledger/__testutils__/device';
import type { Keep } from '@/ledger/keep';
import { useAuthStore } from '@/store/auth';
import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { keyNeed, KeyNeedNotice } from '../KeyNeed';
import { RecoveryScreen } from '../RecoveryScreen';
import { SignOutSheet } from '../SignOutSheet';

/**
 * What a person sees and does with their key, over the real keeper of keys and
 * records and a made-up server: which code counts, and that nothing which was
 * never sent goes without being asked about.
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
  return { router, useRouter: () => router, useFocusEffect: () => undefined, usePathname: () => '/settings', Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text> };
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

const START = clock.now;
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  clock.now = START;
  toast.hide();
  mockRouter.push!.mockClear();
  mockRouter.replace!.mockClear();
  useAuthStore.setState({ status: 'signedIn', user: { ...ACCOUNT, isOnboarded: true } as never });
});
afterEach(() => {
  jest.useRealTimers();
  mockHere.keep = null;
});

async function having({ browser = false, names = ['one'] } = {}) {
  const server = new FakeAccount();
  const device = await new Device(server, browser).open();
  const code = device.state.code ?? device.keep.recoveryCode()!;
  if (browser) await device.keep.begin(code);
  for (const name of names) await device.add(`my ${name}`);
  await device.keep.send();
  mockHere.keep = device.keep;
  return { server, device, code };
}
const opens = async (server: FakeAccount, code: string) => (await (await new Device(server).open()).keep.unlock(code)).ok;
const press = async (label: string | RegExp) => {
  await fireEvent.press(await find(label));
  await settle();
};
/** The locking is real, and takes real time beside the clock of the tests. */
const { setTimeout: later } = jest.requireActual<typeof import('node:timers')>('node:timers');
const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(400);
    await new Promise((resolve) => later(resolve, 10));
  });
async function until<T>(look: () => T): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return look();
    } catch (error) {
      if (n > 200) throw error;
      await settle();
    }
  }
}
const find = (text: string | RegExp) => until(() => screen.getByText(text));
/** The code that stands on the card, in its groups. */
const shown = async () => (await until(() => screen.getByLabelText(/^Muhasabah recovery code: /))).props.accessibilityLabel.replace(/^.*?: /, '').replace(/, /g, '-').replace(/ /g, '') as string;
const type = async (code: string) => {
  await fireEvent.changeText(screen.getByLabelText('Type it here'), code);
  await press('Done');
};

it('I lost my code: the old one counts until the new one is typed back', async () => {
  const { server, code } = await having();
  await renderScreen(<RecoveryScreen />);
  await press('I lost my code');
  expect(await find(/Until you do, your old code still counts/)).toBeTruthy();
  const fresh = await shown();
  expect(await opens(server, code)).toBe(true);
  await type(code);
  await find(/only the newest works|isn’t right|doesn’t open/);
  expect(await opens(server, code)).toBe(true);
  await type(fresh);
  await until(() => expect(currentToast()?.message).toBe('Your new code works'));
  expect([await opens(server, code), await opens(server, fresh)]).toEqual([false, true]);
});

it.each([false, true])('someone may have seen it: says what happens, and everything is locked with a new key (browser: %s)', async (browser) => {
  const { server, code } = await having({ browser });
  await renderScreen(<RecoveryScreen />);
  await press('Someone may have seen it');
  expect(screen.getByText(/other devices are signed out/)).toBeTruthy();
  await press('Continue');
  await find(/everything is locked with the new key, your old code still counts/);
  const fresh = await shown();
  await type(fresh);
  await until(() => expect(server.vault!.keyNumber).toBe(2));
  await until(() => expect(currentToast()?.message).toBe('Your new code works'));
  expect([server.vault!.keyNumber, server.signedOut]).toEqual([2, 1]);
  expect([await opens(server, code), await opens(server, fresh)]).toEqual([false, true]);
  // In a browser the nightly copy has to catch up first
  if (browser) await find('Stay signed in here for a day');
  else expect(screen.queryByText('Stay signed in here for a day')).toBeNull();
});

it('leaving the new code without typing it back changes nothing', async () => {
  const { server, code } = await having();
  await renderScreen(<RecoveryScreen />);
  await press('I lost my code');
  const fresh = await shown();
  await fireEvent.press(screen.getByLabelText(/^(Back|Recovery code|Back to Recovery code)$/));
  await settle();
  expect(await find('I lost my code')).toBeTruthy();
  expect([await opens(server, code), await opens(server, fresh)]).toEqual([true, false]);
});

it('says how many records can’t come along before anything is made', async () => {
  const { server } = await having();
  server.records.rows.set('A'.repeat(22), { id: 'A'.repeat(22), revision: (server.records.revision += 1), keyNumber: 1, box: Buffer.alloc(4096, 1).toString('base64') });
  await renderScreen(<RecoveryScreen />);
  await press('Someone may have seen it');
  await press('Continue');
  expect(await find('One record can’t come along')).toBeTruthy();
  expect(server.next).toBeNull();
  await press('Go on without it');
  const fresh = await shown();
  await type(fresh);
  await until(() => expect(server.vault!.keyNumber).toBe(2));
  expect(await opens(server, fresh)).toBe(true);
});

it('a code that another device pushed out: says so where they come back to', async () => {
  const { server, device, code } = await having();
  const second = await new Device(server).open();
  await second.keep.unlock(code);
  await renderScreen(<RecoveryScreen />);
  await press('Someone may have seen it');
  await press('Continue');
  const fresh = await shown();
  await second.keep.another('key');
  await type(fresh);
  expect(await find('Don’t keep the code you just wrote down')).toBeTruthy();
  expect(device.state.changingKey).toBe(false);
  expect(await opens(server, code)).toBe(true);
});

it('asks for the password on the way, once', async () => {
  const { server } = await having();
  server.password = 'secret';
  await renderScreen(<RecoveryScreen />);
  await press('I lost my code');
  expect(await find('Your password first')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret');
  await press('Continue');
  expect(await find('Your new recovery code')).toBeTruthy();
});

it('reminds on Today after a week, until they have shown that they have it', async () => {
  const { device, code } = await having();
  const { unmount } = await renderScreen(<KeyNeedNotice />);
  expect(screen.queryByText('Do you still have your recovery code?')).toBeNull();
  clock.now += 8 * DAY_MS;
  await unmount();
  await renderScreen(<KeyNeedNotice />);
  await press('Check it');
  expect(mockRouter.push).toHaveBeenCalledWith('/settings/recovery');
  await act(async () => void (await device.keep.codeKept(code)));
  expect(screen.queryByText('Do you still have your recovery code?')).toBeNull();
});

it('31: signing out says what would be lost, and keeps it unless they say so', async () => {
  const { server, device } = await having();
  server.offline = true;
  await device.add('my two');
  await device.keep.send();
  const close = jest.fn();
  await renderScreen(<SignOutSheet visible onClose={close} />);
  expect(screen.getByText('One change is only on this device')).toBeTruthy();
  await press('Stay signed in');
  expect(close).toHaveBeenCalled();
  expect(await device.keep.leave({ tryFirst: false })).toBe(false);
  expect(device.shelves.size).toBe(1);
  await device.again();
  expect(await device.has()).toEqual(['one', 'two']);
  await device.keep.leave({ tryFirst: false, losing: true });
  expect(device.shelves.size).toBe(0);
  expect(device.held).toBeNull();
});

it.each([true, false])('32: erased on another device: says what never left this one, and keeps or clears it (keep: %s)', async (keepIt) => {
  const { server, code } = await having();
  const second = await new Device(server).open();
  await second.keep.unlock(code);
  await second.keep.send();
  server.offline = true;
  await second.add('my two');
  await second.keep.send();
  server.offline = false;
  await mockHere.keep!.startAgain();
  await second.keep.send();
  mockHere.keep = second.keep;
  await renderScreen(<Unlock />);
  expect(await find('One change never left this device')).toBeTruthy();
  if (keepIt) {
    await press('Keep these entries');
    expect(await find('Open your entries')).toBeTruthy();
    expect(await second.has()).toEqual(['one', 'two']);
  } else {
    await press('Clear this device');
    expect(await second.has()).toEqual(['one', 'two']);
    await press('Clear it');
    expect(await second.has()).toEqual([]);
  }
});

it('lets go of what never got here with a new key, asked for in the notice itself', async () => {
  const { device } = await having();
  device.keep.state.setState({ missing: 2 });
  await renderScreen(<RecoveryScreen />);
  expect(await find('2 records never got here')).toBeTruthy();
  await press('Make a new key');
  expect(await find('Your old code stops working. Your other devices are signed out, and ask for the new code once.')).toBeTruthy();
});

it('says what the person can do about records that are not here, and about a server that lost the newest key', async () => {
  await having();
  const now = Date.parse('2026-12-23T10:00:00Z');
  const state = { ...(mockHere.keep as unknown as Keep).state.getState(), standing: 'open' as const, codeKept: true };
  expect(keyNeed({ ...state, missing: 2 }, 'recovery', now)).toBe('missing');
  expect(keyNeed({ ...state, missing: 2 }, 'today', now)).toBeNull();
  expect(keyNeed({ ...state, leaving: 3 }, 'today', now)).toBe('leaving');
  expect(keyNeed({ ...state, leaving: 3, behind: 'here' }, 'today', now)).toBe('theirs');
});
