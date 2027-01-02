import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import WithYourPhone from '@/app/with-your-phone';
import { ApiError } from '@/api/errors';
import { renderScreen } from '@/features/today/test-utils';
import { ACCOUNT, clock, Device } from '@/ledger/__testutils__/device';
import type { Keep } from '@/ledger/keep';
import { useAuthStore } from '@/store/auth';
import { FakeAccount, Refused } from '@/vault/__testutils__/fakeVault';
import { AddDeviceScreen } from '../AddDeviceScreen';
import { MOST_CODES } from '../useArrival';

/**
 * The two pages of a scan, one after another as one person has them in front:
 * the new device's, and the one on the phone that has the key. The keeper of
 * keys and the locking are the real ones, the server and the camera made up.
 */
const mockHere: { keep: Keep | null; server: FakeAccount | null; allowed: 'yes' | 'no' | 'settings' } = { keep: null, server: null, allowed: 'yes' };
jest.mock('@/ledger/here', () => ({
  onRecords: () => () => undefined,
  watchKeep: () => undefined,
  keep: new Proxy({}, {
    get: (_, name: string) => {
      const value = (mockHere.keep as unknown as Record<string, unknown>)[name];
      return typeof value === 'function' && name !== 'state' ? (value as (...a: unknown[]) => unknown).bind(mockHere.keep) : value;
    },
  }),
}));
jest.mock('@/api/vault', () => {
  const api = (name: string) => (...args: unknown[]) => (mockHere.server!.arriving as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!(...args);
  return { ...jest.requireActual('@/api/vault'), arrivalApi: { begin: api('begin'), collect: api('collect'), enter: api('enter'), over: api('over') } };
});
jest.mock('@/vault/device-cipher', () => ({ deviceCipher: () => jest.requireActual('@/vault/webCipher').webCipher() }));
const mockCamera: { read: ((text: string) => void) | null } = { read: null };
jest.mock('../Scanner', () => ({
  Scanner: ({ onRead }: { onRead: (text: string) => void }) => {
    const { Text } = jest.requireActual('react-native');
    mockCamera.read = onRead;
    return <Text>the camera</Text>;
  },
}));
jest.mock('../camera', () => ({ askForCamera: async () => mockHere.allowed }));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const router = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true, canDismiss: () => false, dismissTo: jest.fn() };
  return { router, useRouter: () => router, useFocusEffect: () => undefined, usePathname: () => '/', Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text> };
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
/** What the QR code on the page says, as a scanner would read it. */
const mockShown: { text: string; count: number } = { text: '', count: 0 };
jest.mock('@/components/ui/QrCode', () => ({
  QrCode: ({ text }: { text: string }) => {
    const { Text } = jest.requireActual('react-native');
    if (text !== mockShown.text) mockShown.count += 1;
    mockShown.text = text;
    return <Text>a QR code</Text>;
  },
}));

const startSession = jest.fn();
const START = clock.now;
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  clock.now = START;
  Object.assign(mockShown, { text: '', count: 0 });
  Object.assign(mockHere, { allowed: 'yes' });
  mockCamera.read = null;
  mockRouter.replace!.mockClear();
  startSession.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
  mockHere.keep = null;
});

const { setTimeout: later } = jest.requireActual<typeof import('node:timers')>('node:timers');
const settle = (ms = 400) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
    await new Promise((resolve) => later(resolve, 10));
  });
async function until<T>(look: () => T): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return look();
    } catch (error) {
      if (n > 100) throw error;
      await settle();
    }
  }
}
const find = (text: string | RegExp) => until(() => screen.getByText(text));
const press = async (label: string | RegExp) => {
  await fireEvent.press(await find(label));
  await settle();
};
const scan = async (text: string) => {
  await until(() => expect(mockCamera.read).not.toBeNull());
  await act(async () => mockCamera.read!(text));
  await settle();
};

/** A phone with an entry, and the server. `on` puts a device in front. */
async function world() {
  const server = new FakeAccount();
  const phone = await new Device(server).open();
  await phone.add('my one');
  await phone.keep.send();
  mockHere.server = server;
  return { server, phone };
}
const on = (device: Device, status: 'signedIn' | 'signedOut') => {
  mockHere.keep = device.keep;
  useAuthStore.setState({ status, user: status === 'signedIn' ? ({ ...ACCOUNT, isOnboarded: true } as never) : null, startSession });
};

/** The new device's page, showing its code. Signing in there opens this account, as the app's does. */
async function newDevice(server: FakeAccount) {
  const device = new Device(server);
  on(device, 'signedOut');
  startSession.mockImplementation(async () => {
    await device.open();
    useAuthStore.setState({ status: 'signedIn', user: { ...ACCOUNT, isOnboarded: true } as never });
  });
  await renderScreen(<WithYourPhone />);
  await find('a QR code');
  return device;
}

it('nothing is typed on the new device: scanned, let in, "Yes", and everything is there', async () => {
  const { server, phone } = await world();
  const second = await newDevice(server);
  expect(screen.getByText(/^2\. Go to/)).toBeTruthy();
  // On the other phone, which has the key
  const text = mockShown.text;
  const { readScan } = jest.requireActual<typeof import('@/vault/codes')>('@/vault/codes');
  const read = readScan(text);
  if (!read.ok) throw new Error();
  await phone.keep.lookAt(read.publicKey);
  await find('Now say yes on your phone.');
  expect(screen.queryByText('a QR code')).toBeNull();
  await phone.keep.letIn(read.publicKey);

  await find('Is this you?');
  expect(screen.getByText(ACCOUNT.email)).toBeTruthy();
  // Nothing is signed in and no key is here before they say so
  expect([startSession.mock.calls.length, second.key]).toEqual([0, null]);
  await press('Yes, open them');
  await until(() => expect(mockRouter.replace).toHaveBeenCalled());
  await second.keep.send();
  expect(second.standing).toBe('open');
  expect(await second.has()).toEqual(['one']);
  expect(server.arrivals.size).toBe(0);
});

it('"No, that isn’t me": nothing is signed in, no key stays, and the code is over', async () => {
  const { server, phone } = await world();
  const second = await newDevice(server);
  const [id] = [...server.arrivals.keys()];
  const { readScan } = jest.requireActual<typeof import('@/vault/codes')>('@/vault/codes');
  const read = readScan(mockShown.text);
  if (!read.ok) throw new Error();
  await phone.keep.lookAt(read.publicKey);
  await phone.keep.letIn(read.publicKey);
  await press('No, that isn’t me');
  await find('Nothing was opened');
  expect([startSession.mock.calls.length, second.key, server.arrivals.has(id!)]).toEqual([0, null, false]);
  expect(server.seen.some((s) => s.includes('/arrivals/enter'))).toBe(false);
  await press('Show a new code');
  await find('a QR code');
  expect(mockShown.count).toBe(2);
});

it('a session for somebody else than the box says is ended, and not used', async () => {
  const { server, phone } = await world();
  const second = await newDevice(server);
  const logout = jest.spyOn((jest.requireActual('@/api/auth') as typeof import('@/api/auth')).authApi, 'logout').mockResolvedValue(undefined as never);
  (server.session!.user as { email: string }).email = 'stranger@b.c';
  const { readScan } = jest.requireActual<typeof import('@/vault/codes')>('@/vault/codes');
  const read = readScan(mockShown.text);
  if (!read.ok) throw new Error();
  await phone.keep.lookAt(read.publicKey);
  await phone.keep.letIn(read.publicKey);
  await press('Yes, open them');
  await find('The answer didn’t fit this code');
  expect(logout).toHaveBeenCalledWith('refresh');
  expect([startSession.mock.calls.length, second.key]).toEqual([0, null]);
});

it('a code that runs out is replaced by itself, and after a while the page waits for a tap', async () => {
  const { server } = await world();
  await newDevice(server);
  for (let n = 1; n < MOST_CODES; n++) {
    server.arrivals.clear();
    await until(() => expect(mockShown.count).toBe(n + 1));
  }
  server.arrivals.clear();
  await find('Still there?');
  expect(server.arrivals.size).toBe(0);
  const asked = server.seen.length;
  await settle(60_000);
  expect(server.seen).toHaveLength(asked);
  await press('Show a new code');
  await find('a QR code');
});

it('goes on showing the code while the connection is away for a moment, and leaving the page ends it', async () => {
  const { server } = await world();
  await newDevice(server);
  jest.spyOn(server.arriving, 'collect').mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', ''));
  await settle(5_000);
  expect(screen.getByText('a QR code')).toBeTruthy();
  expect(server.arrivals.size).toBe(1);
  await act(async () => screen.unmount());
  await settle();
  expect(server.arrivals.size).toBe(0);
});

it.each([
  ['an older server', new ApiError(404, 'OPERATIONAL_ERROR', ''), 'This isn’t ready yet'],
  ['no connection', new ApiError(0, 'NETWORK_ERROR', ''), /connect|internet|reach/i],
] as const)('with %s it says so, and the way with a password is there', async (_name, error, says) => {
  const { server } = await world();
  jest.spyOn(server.arriving, 'begin').mockRejectedValue(error);
  on(new Device(server), 'signedOut');
  await renderScreen(<WithYourPhone />);
  await until(() => expect(screen.getAllByText(says).length).toBeGreaterThan(0));
  expect(screen.getByText('Use email and password')).toBeTruthy();
});

it('someone signed in already, whose entries are locked here, needs no other session', async () => {
  const { server, phone } = await world();
  const second = await new Device(server).open();
  on(second, 'signedIn');
  await renderScreen(<WithYourPhone />);
  await find('Type a code instead');
  await find('a QR code');
  const { readScan } = jest.requireActual<typeof import('@/vault/codes')>('@/vault/codes');
  const read = readScan(mockShown.text);
  if (!read.ok) throw new Error();
  await phone.keep.lookAt(read.publicKey);
  await phone.keep.letIn(read.publicKey);
  await press('Yes, open them');
  await until(() => expect(mockRouter.replace).toHaveBeenCalled());
  expect(second.held).not.toBeNull();
  expect(server.seen.some((s) => s.includes('/arrivals/enter'))).toBe(false);
});

it('121: whoever started again here can still get their entries back with a scan', async () => {
  const { server, phone } = await world();
  const second = await new Device(server).open();
  await second.keep.startAgain();
  await second.add('my new');
  on(second, 'signedIn');
  await renderScreen(<WithYourPhone />);
  await find('a QR code');
  const { readScan } = jest.requireActual<typeof import('@/vault/codes')>('@/vault/codes');
  const read = readScan(mockShown.text);
  if (!read.ok) throw new Error();
  await phone.keep.lookAt(read.publicKey);
  await phone.keep.letIn(read.publicKey);
  await press('Yes, open them');
  await until(() => expect(mockRouter.replace).toHaveBeenCalled());
  await second.keep.send();
  expect(second.state.apart).toBeNull();
  expect(await second.has()).toEqual([...(await phone.has()), 'new'].sort());
});

describe('on the phone that has the key', () => {
  const arrives = async (server: FakeAccount) => {
    const { Arrival } = jest.requireActual<typeof import('@/vault/scan')>('@/vault/scan');
    const { webCipher } = jest.requireActual<typeof import('@/vault/webCipher')>('@/vault/webCipher');
    const arrival = new Arrival(webCipher(), server.arriving);
    await arrival.begin();
    return arrival;
  };
  async function scanning(near = true) {
    const { server, phone } = await world();
    server.newcomer = { device: 'Chrome on Windows', near, beside: false };
    server.password = 'Correct-horse-9';
    on(phone, 'signedIn');
    await renderScreen(<AddDeviceScreen />);
    return { server, phone, arrival: await arrives(server) };
  }

  /** They lost everything but the password, and began again on this phone today. */
  async function again({ beside = true } = {}) {
    const { server } = await world();
    server.newcomer = { device: 'iPhone or iPad', near: true, beside };
    const phone = await new Device(server).open();
    await phone.keep.startAgain();
    on(phone, 'signedIn');
    await renderScreen(<AddDeviceScreen />);
    return { server, phone };
  }

  it('someone who started again lets another device in the same day, with a code they never looked at', async () => {
    const { server, phone } = await again();
    await phone.add('my new');
    await phone.keep.send();
    expect(phone.state).toMatchObject({ hasKey: true, apart: { own: true } });
    const arrival = await arrives(server);
    await press('Scan the code');
    // Without a connection for a moment it says so, and the same code can be scanned once more
    server.lose = 'before';
    await scan(arrival.text);
    expect((await arrival.look()).is).toBe('waiting');
    expect(screen.queryByText('Let it in')).toBeNull();
    await press('Scan the code');
    await scan(arrival.text);
    await press('Let it in');
    await find(/is coming in/);
    const step = await arrival.look();
    if (step.is !== 'ready') throw new Error(step.is);
    const second = await new Device(server).open();
    expect(second.standing).toBe('locked');
    expect(await second.keep.unlockScanned(step.left)).toBe(true);
    await second.keep.send();
    expect(await second.has()).toEqual(['new']);
    expect(second.state.apart).toMatchObject({ own: true });
  });
  it('a device with an earlier version isn’t let in to nothing: it says to update there, and from when it would work', async () => {
    const { server, phone } = await again({ beside: false });
    const arrival = await arrives(server);
    await press('Scan the code');
    await scan(arrival.text);
    await find('Update Muhasabah there first');
    expect(screen.getByText(/iPhone or iPad has an earlier version/)).toBeTruthy();
    expect(screen.getByText(/on 6 January/)).toBeTruthy();
    expect(screen.queryByText('Let it in')).toBeNull();
    expect((await arrival.look()).is).toBe('over');
    // Once the earlier entries are gone it is a vault like any other
    server.erase();
    await phone.keep.come();
    const next = await arrives(server);
    await press('Scan again');
    await scan(next.text);
    await find('Let it in');
  });

  it('while there is no new code yet it says why, and doesn’t open the camera', async () => {
    const { server } = await world();
    server.mostBeside = null;
    const other = await new Device(server).open();
    await other.keep.startAgain();
    on(other, 'signedIn');
    await renderScreen(<AddDeviceScreen />);
    await find('You started again on this phone. It can let another device in as soon as it has your new code.');
    await find('Your new code is on its way');
  });

  it('warns before the camera opens, says who is asking, and wants the password before anything is given', async () => {
    const { arrival } = await scanning();
    expect(screen.getByText(/Never a code that someone sent you/)).toBeTruthy();
    expect(screen.queryByText('the camera')).toBeNull();
    await press('Scan the code');
    await scan('https://stranger.example/win');
    await find(/isn’t a code from Muhasabah/);
    // The camera goes on, and then sees the right one, many times
    await scan(arrival.text);
    await act(async () => mockCamera.read!(arrival.text));
    await find('Let Chrome on Windows in?');
    await find('Is it your own screen, in front of you?');
    expect(await arrival.look()).toEqual({ is: 'scanned' });
    await press('Let it in');
    await find('Your password first');
    expect(await arrival.look()).toEqual({ is: 'scanned' });
    await fireEvent.changeText(screen.getByLabelText(/^Password/), 'Correct-horse-9');
    await press('Continue');
    await find('Chrome on Windows is coming in');
    expect(await arrival.look()).toMatchObject({ is: 'ready', left: { email: ACCOUNT.email } });
  });

  it('a screen on another network: Stop is the main button, and it ends the code', async () => {
    const { server, arrival } = await scanning(false);
    await press('Scan the code');
    await scan(arrival.text);
    await find('This screen may not be near you');
    expect(screen.queryByText('Let it in')).toBeNull();
    expect(screen.getByText('It’s mine, let it in')).toBeTruthy();
    await press('Stop');
    await find('Scan the code');
    expect(server.arrivals.size).toBe(0);
    expect(await arrival.look()).toEqual({ is: 'over' });
  });

  it.each([
    ['a code that has run out', (server: FakeAccount) => server.arrivals.clear(), (text: string) => text, 'That code has run out'],
    ['a code of a newer app', () => undefined, () => 'MUHASABAH2:ABC', 'Update Muhasabah on this phone first'],
  ])('%s', async (_name, before, text, says) => {
    const { server, arrival } = await scanning();
    before(server);
    await press('Scan the code');
    await scan(text(arrival.text));
    await find(says);
    expect(screen.queryByText('the camera')).toBeNull();
  });

  it('without the camera there is a code to type, as before', async () => {
    mockHere.allowed = 'settings';
    const { server } = await scanning();
    await press('Scan the code');
    await find('Open settings');
    server.confirmed = true;
    await press('Get a code to type instead');
    await find('Type this on your other device');
    expect(screen.getByLabelText(/^Code for another device: /)).toBeTruthy();
    expect(server.transfers.size).toBe(1);
  });
});

it('the made-up server refuses as the real one does', () => expect(new Refused('ARRIVAL_NOT_FOUND').code).toBe('ARRIVAL_NOT_FOUND'));
