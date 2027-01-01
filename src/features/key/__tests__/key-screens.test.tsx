import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Share } from 'react-native';
import Unlock from '@/app/unlock';
import { NoteStrip } from '@/components/ui/NoteStrip';
import { toast } from '@/components/ui/Toast';
import { currentToast, renderScreen } from '@/features/today/test-utils';
import { ACCOUNT, clock, DAY_MS, Device } from '@/ledger/__testutils__/device';
import type { Keep } from '@/ledger/keep';
import { useAuthStore } from '@/store/auth';
import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { localDay } from '@/features/today/date';
import { useNotes } from '@/features/today/notes';
import { keyNeed, SaveCodeEarly, useKeyNote } from '../KeyNeed';
import { RecoveryScreen } from '../RecoveryScreen';
import { RemovalSheet } from '../RemovalSheet';
import { SignOutSheet } from '../SignOutSheet';

/** What Today says about it. */
function OnToday() {
  const { note, apart, sheet } = useKeyNote();
  const { over, close } = useNotes([note, apart].filter((n) => n !== null), true, localDay(new Date(Date.now())));
  return (
    <>
      <NoteStrip note={over} onClose={close} />
      {sheet}
    </>
  );
}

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
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), answersHere: () => true }));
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

/** `unseen`: as someone is after signing up. Otherwise they have the code of their first key, as everyone did before sign-up left it out. */
async function having({ browser = false, names = ['one'], unseen = false } = {}) {
  const server = new FakeAccount();
  const device = await new Device(server, browser).open();
  const code = device.firstCode;
  if (!unseen) await device.keep.codeSaved();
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
  const { unmount } = await renderScreen(<OnToday />);
  expect(screen.queryByText('Do you still have your recovery code?')).toBeNull();
  clock.now += 8 * DAY_MS;
  await unmount();
  await renderScreen(<OnToday />);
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

describe('someone who signed up without a code', () => {
  const shared = (action: string) => jest.spyOn(Share, 'share').mockResolvedValue({ action } as never);
  const card = 'If you ever lose this phone';
  /** Closes what Today says, and looks every day after: how many days it stayed away. */
  async function closedFor(): Promise<number> {
    await renderScreen(<OnToday />);
    await act(async () => fireEvent.press(screen.getByTestId('note-close')));
    expect(screen.queryByTestId('note-close')).toBeNull();
    for (let day = 0; day < 30; day++, clock.now += DAY_MS) {
      await screen.unmount();
      await renderScreen(<OnToday />);
      if (screen.queryByTestId('note-close')) return day;
    }
    return 30;
  }

  it('is asked on Today on the third day, once there is something to lose, and a week after they closed it', async () => {
    const { device } = await having({ unseen: true, names: [] });
    const asked = async () => {
      const { unmount } = await renderScreen(<OnToday />);
      const there = screen.queryByText(card) !== null;
      await unmount();
      return there;
    };
    const days: boolean[] = [];
    clock.now += 2 * DAY_MS;
    expect(await asked()).toBe(false);
    await device.pray('FAJR');
    clock.now -= 2 * DAY_MS;
    for (let day = 1; day <= 4; day++, clock.now += DAY_MS) days.push(await asked());
    expect(days).toEqual([false, false, true, true]);
    expect(await closedFor()).toBe(7);
  });

  it('is asked a day sooner in a browser, and again the next day', async () => {
    const { device } = await having({ unseen: true, browser: true });
    await device.pray('FAJR');
    const state = () => keyNeed(device.state, 'today', clock.now);
    expect(state()).toBeNull();
    clock.now += DAY_MS;
    expect(state()).toBe('save');
    expect(await closedFor()).toBe(1);
  });

  it('gives their password, sees one code, saves it, and it opens a new phone', async () => {
    const { server, device } = await having({ unseen: true });
    await device.pray('FAJR');
    server.password = 'secret';
    clock.now += 2 * DAY_MS;
    const today = await renderScreen(<OnToday />);
    await press('Save it now');
    await find('Your password first');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'secret');
    await press('Continue');
    await until(() => expect(mockRouter.push).toHaveBeenCalledWith('/settings/recovery'));
    await today.unmount();

    await renderScreen(<RecoveryScreen />);
    await find('Your way back in');
    const code = await shown();
    expect(await opens(server, code)).toBe(true);
    const share = shared(Share.dismissedAction);
    await press('Save it');
    // They closed the phone's sheet: nothing was saved
    expect(screen.queryByText('I’ve saved it')).toBeNull();
    share.mockResolvedValue({ action: Share.sharedAction } as never);
    await press('Save it');
    expect(share).toHaveBeenLastCalledWith(expect.objectContaining({ message: code }));
    await press('I’ve saved it');
    expect(device.state).toMatchObject({ code: null, codeMark: null });
    expect(await find('I lost my code')).toBeTruthy();
    expect(keyNeed(device.state, 'today', clock.now)).toBeNull();
    // Only typing it back proves that they have it: asked once, a week later
    clock.now += 8 * DAY_MS;
    expect(keyNeed(device.state, 'today', clock.now)).toBe('check');
    share.mockRestore();
  });

  it('leaves the page without saying that they have it: Today offers the same code again, and after a restart asks whether they have it', async () => {
    const { device } = await having({ unseen: true });
    await renderScreen(<RecoveryScreen />);
    expect(screen.queryByText('I lost my code')).toBeNull();
    // The server's email names this row, also when this device knows of no code
    expect(screen.getByText('Someone may have seen it')).toBeTruthy();
    await press('Show my code');
    const code = await shown();
    await fireEvent.press(screen.getByLabelText(/^(Back|Go back)$/));
    expect(keyNeed(device.state, 'today', clock.now)).toBe('save');
    await screen.unmount();
    await renderScreen(<OnToday />);
    await press('Save it now');
    expect(device.state.code).toBe(code);
    await screen.unmount();
    await device.again();
    expect(keyNeed(device.state, 'today', clock.now)).toBe('check');
  });

  it('is told before signing out that nobody could open their entries, with staying as the main button', async () => {
    await having({ unseen: true });
    await renderScreen(<SignOutSheet visible onClose={() => undefined} />);
    expect(await find('You don’t have a recovery code yet')).toBeTruthy();
    expect(screen.getByText('Stay signed in')).toBeTruthy();
    await press('Save one first');
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/recovery');
  });
});

describe('a second device, before anyone has a recovery code', () => {
  /** A phone signed up, and let this device in with a ten-minute code. */
  async function letIn({ browser = false } = {}) {
    const { server, device: phone } = await having({ unseen: true });
    await phone.pray('FAJR');
    await phone.keep.send();
    const { code } = await phone.keep.leaveKey();
    const device = await new Device(server, browser).open();
    await device.keep.unlock(code);
    await device.keep.send();
    mockHere.keep = device.keep;
    return { server, phone, device };
  }

  it('without a code yet: names the phone and the browser where one can be had, before starting again too', async () => {
    const { server } = await having({ unseen: true, browser: true });
    mockHere.keep = (await new Device(server).open()).keep;
    await renderScreen(<Unlock />);
    const where = /On a phone: Settings, Recovery code, Add a device\. In the browser where you signed up: Settings, Recovery code, Show my code\./;
    expect(await find(where)).toBeTruthy();
    await press('I don’t have a code');
    expect(await find(/Any phone or browser where you’re still signed in can also give you a code/)).toBeTruthy();
    expect(screen.getAllByText(where, { includeHiddenElements: true })).toHaveLength(2);
  });

  it.each([false, true])('says before signing out that there is none (browser: %s)', async (browser) => {
    const { phone } = await letIn({ browser });
    const sheet = await renderScreen(<SignOutSheet visible onClose={() => undefined} />);
    expect(await find('You don’t have a recovery code yet')).toBeTruthy();
    expect(screen.queryByText(/can’t show a code/)).toBeNull();
    await sheet.unmount();
    // The phone makes one meanwhile: now that wouldn't be so
    await phone.keep.firstCode();
    await renderScreen(<SignOutSheet visible onClose={() => undefined} />);
    expect(await find('Do you still have your recovery code?')).toBeTruthy();
  });

  it('a browser sends them to the phone, and can make it when the phone is gone', async () => {
    const { server, device } = await letIn({ browser: true });
    clock.now += 2 * DAY_MS;
    const today = await renderScreen(<OnToday />);
    expect(await find('You don’t have a recovery code yet')).toBeTruthy();
    expect(screen.queryByText('Save it now')).toBeNull();
    await press('How to save one');
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/recovery');
    await today.unmount();
    await renderScreen(<RecoveryScreen />);
    expect(await find(/any other device asks for it once/)).toBeTruthy();
    await press('Make it here');
    const code = await shown();
    expect(await opens(server, code)).toBe(true);
    expect(device.state.codeMark).toBe('shown');
  });
});

describe('the first code, hidden again', () => {
  it('goes from the page after ten minutes, which then asks whether they have it', async () => {
    const { server } = await having({ unseen: true });
    await renderScreen(<RecoveryScreen />);
    await press('Show my code');
    const code = await shown();
    expect(await find(/If you get an email about a new recovery code or a new key, this is the one it means/)).toBeTruthy();
    await act(async () => void (await jest.advanceTimersByTimeAsync(10 * 60_000)));
    expect(await find('Did you save your code?')).toBeTruthy();
    expect(screen.queryByLabelText(/^Muhasabah recovery code: /)).toBeNull();
    await press('Yes, check it');
    await fireEvent.changeText(screen.getByLabelText('Recovery code'), code);
    await press('Check');
    await until(() => expect(currentToast()?.message).toBe('That’s the right code'));
    expect(screen.queryByText('Did you save your code?')).toBeNull();
    expect(await opens(server, code)).toBe(true);
  });

  it('and gives another one to someone who hasn’t', async () => {
    const { server } = await having({ unseen: true });
    await renderScreen(<RecoveryScreen />);
    await press('Show my code');
    const before = await shown();
    await act(async () => void (await jest.advanceTimersByTimeAsync(10 * 60_000)));
    await press('No, get a new one');
    const code = await shown();
    await type(code);
    await until(() => expect(currentToast()?.message).toBe('Your new code works'));
    expect([await opens(server, before), await opens(server, code)]).toEqual([false, true]);
  });
});

it('a browser offers the code early, in one line, once something is logged', async () => {
  const { server, device } = await having({ unseen: true, browser: true, names: [] });
  const line = 'Save your recovery code now';
  await renderScreen(<SaveCodeEarly />);
  expect(screen.queryByText(line)).toBeNull();
  await act(async () => device.pray('FAJR'));
  expect(await find(line)).toBeTruthy();
  // The note says it from the second day on
  await screen.unmount();
  clock.now += DAY_MS;
  await renderScreen(<SaveCodeEarly />);
  expect(screen.queryByText(line)).toBeNull();
  await screen.unmount();
  clock.now -= DAY_MS;
  server.password = 'secret';
  await renderScreen(<SaveCodeEarly />);
  await press(line);
  await find('Your password first');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret');
  await press('Continue');
  await until(() => expect(mockRouter.push).toHaveBeenCalledWith('/settings/recovery'));
  expect(await opens(server, device.state.code!)).toBe(true);
});

it('a phone doesn’t offer it early: it keeps its key, and asks on the third day', async () => {
  const { device } = await having({ unseen: true });
  await device.pray('FAJR');
  await renderScreen(<SaveCodeEarly />);
  expect(screen.queryByText('Save your recovery code now')).toBeNull();
});

describe('121: starting again is asked for by its name, twice, and can be undone', () => {
  /** Another device of theirs, signed in with the password alone. */
  async function withoutKey(browser = false) {
    const { server, device: phone, code } = await having();
    const second = await new Device(server, browser).open();
    mockHere.keep = second.keep;
    return { server, phone, code, second };
  }
  const hidden = { includeHiddenElements: true };
  const closeIt = () => act(async () => fireEvent.press(screen.getByTestId('note-close')));

  it('offers the other phone first, and one press erases nothing', async () => {
    const { server, second } = await withoutKey();
    await renderScreen(<Unlock />);
    await press('I don’t have a code');
    expect(screen.getAllByRole('button', hidden).map((b) => b.props.accessibilityLabel ?? '').join()).not.toMatch(/Start again/);
    await press('Erase my earlier entries');
    expect(await find('Erase your earlier entries?')).toBeTruthy();
    expect(screen.getByText(/They’ll be erased on \d+ \w+\. Until then you can stop it on a phone or browser that has them\./)).toBeTruthy();
    expect(server.waits.removalDue).toBeNull();
    await press('Keep my entries');
    expect([server.waits.removalDue, second.state.apart]).toEqual([null, null]);
    // Asked for once more, it begins at the first question again
    await press('I don’t have a code');
    await press('Use my other phone');
    expect(mockRouter.push).toHaveBeenCalledWith('/with-your-phone');
    expect(server.waits.removalDue).toBeNull();
  });

  it('gives the new code right away, and it opens what they log from then on', async () => {
    const { server, second } = await withoutKey();
    const page = await renderScreen(<Unlock />);
    await press('I don’t have a code');
    await press('Erase my earlier entries');
    expect(screen.getByText('You begin again right away, with nothing logged and a new recovery code.')).toBeTruthy();
    await press(/^Erase them on /);
    await until(() => expect(mockRouter.push).toHaveBeenCalledWith('/settings/recovery'));
    const code = second.state.code!;
    await page.unmount();
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction } as never);
    const shown = await renderScreen(<RecoveryScreen />);
    expect(await find('Your way back in')).toBeTruthy();
    await press('Save it');
    expect(share.mock.calls[0]![0]).toMatchObject({ message: expect.stringContaining(code) });
    await press('I’ve saved it');
    // The page is as for anyone with a code, and still leads back to the earlier entries
    expect(await find('Your earlier entries are erased on 6 January')).toBeTruthy();
    expect(screen.getByText('I lost my code')).toBeTruthy();
    expect(screen.getByText('Add a device')).toBeTruthy();
    await shown.unmount();
    await second.add('my new');
    await second.keep.send();
    const third = await new Device(server).open();
    expect(await third.keep.unlock(code)).toMatchObject({ ok: true });
    await third.keep.send();
    expect(await third.has()).toEqual(['new']);
  });

  it('Today says the day afterwards, also without the internet, and leads back to the entries', async () => {
    const { server, second, code } = await withoutKey();
    await second.keep.startAgain();
    await second.keep.codeSaved();
    server.offline = true;
    await second.again();
    mockHere.keep = second.keep;
    const today = await renderScreen(<OnToday />);
    expect(await find('Your earlier entries are erased on 6 January')).toBeTruthy();
    await press('Get them back');
    expect(mockRouter.push).toHaveBeenCalledWith('/unlock');
    await today.unmount();
    server.offline = false;
    // Typing the new code there says which one is wanted
    const page = await renderScreen(<Unlock />);
    expect(await find('Open your earlier entries')).toBeTruthy();
    expect(screen.queryByText('I don’t have a code')).toBeNull();
    const type = async (typed: string) => {
      await fireEvent.changeText(screen.getByLabelText('Code'), typed);
      await press('Open');
    };
    await type(second.codes.at(-1)!);
    expect(await find(/^That’s your new code\./)).toBeTruthy();
    await type(code);
    await until(() => expect(second.state.apart).toBeNull());
    await page.unmount();
    // Opening them again was the answer: nothing waits any more, and nobody is asked
    await until(() => expect(server.waits.removalDue).toBeNull());
    await renderScreen(<><RemovalSheet /><OnToday /></>);
    await settle();
    expect(screen.queryByText(/erased on/)).toBeNull();
    expect(await second.has()).toEqual(['one']);
  });

  it('someone who never saw their new code is asked first, and the way back comes after that', async () => {
    const { server, second } = await withoutKey();
    server.cut = { what: 'PUT /vault', when: 'after' };
    await second.keep.startAgain();
    await second.again();
    mockHere.keep = second.keep;
    await until(() => expect(second.state).toMatchObject({ codeMark: 'unseen', apart: { own: true } }));
    const today = await renderScreen(<OnToday />);
    expect(await find('If you ever lose this phone')).toBeTruthy();
    // Closed, it brings up nothing else that day
    await closeIt();
    expect(screen.queryByText(/erased on/)).toBeNull();
    await today.unmount();
    clock.now += DAY_MS;
    const next = await renderScreen(<OnToday />);
    expect(await find('Your earlier entries are erased on 6 January')).toBeTruthy();
    await next.unmount();
    await renderScreen(<RecoveryScreen />);
    await press('Show my code');
    expect(await find('Your way back in')).toBeTruthy();
    expect(second.state.code).toBeTruthy();
  });

  it('says why there is no code yet, and never leaves it at that', async () => {
    const { server, second } = await withoutKey();
    server.mostBeside = null;
    await second.keep.startAgain();
    await renderScreen(<RecoveryScreen />);
    expect(screen.getByText('You started again on this device, and don’t have a new code yet. Until you do, what you log stays on this device alone.')).toBeTruthy();
    expect(screen.getByText('Our server can’t make it yet. It’s here as soon as it can. That is on 6 January at the latest.')).toBeTruthy();
    const why = (state: object) => act(async () => second.keep.state.setState(state));
    await why({ failed: true });
    expect(screen.getByText('You get your new code once you’re online')).toBeTruthy();
    await why({ failed: false, apart: { due: '2027-01-06T10:00:00.000Z', why: 'full' } });
    expect(screen.getByText(/You get a new code here on 6 January\./)).toBeTruthy();
    await why({ apart: { due: '2027-01-06T10:00:00.000Z', why: 'other' } });
    await press('Type that code');
    expect(mockRouter.push).toHaveBeenCalledWith('/unlock');
    // Once the server can, the page has it without a word from them
    await why({ apart: { due: '2027-01-06T10:00:00.000Z', why: 'server' } });
    server.mostBeside = 2;
    await act(async () => void (await second.keep.come()));
    expect(await find('Show my code')).toBeTruthy();
    expect(screen.queryByText(/don’t have a new code yet/)).toBeNull();
  });

  it('two devices that waited: the second can have a code of its own when the first is gone', async () => {
    const { server, second } = await withoutKey();
    server.mostBeside = null;
    await second.keep.startAgain();
    await second.add('my second');
    server.mostBeside = 2;
    await (await new Device(server).open()).keep.startAgain();
    await second.keep.come();
    await renderScreen(<RecoveryScreen />);
    expect(await find('Another device has your new code')).toBeTruthy();
    await press('Make one here instead');
    expect(await find('Your way back in')).toBeTruthy();
    await until(() => expect(second.state).toMatchObject({ codeMark: 'shown', waiting: 0, apart: { own: true } }));
    expect(server.beside).toHaveLength(2);
  });

  it('closes for the day and comes back the next, without answering anything', async () => {
    const { server, second, code } = await withoutKey();
    await second.keep.startAgain();
    await second.keep.codeSaved();
    await second.keep.send();
    const asked = server.seen.length;
    const today = await renderScreen(<OnToday />);
    await closeIt();
    await settle();
    expect(screen.queryByText(/erased on/)).toBeNull();
    expect([server.waits.removalDue, second.state.apart, server.seen.length]).toEqual(['2027-01-06T10:00:00.000Z', { due: '2027-01-06T10:00:00.000Z', own: true }, asked]);
    await today.unmount();
    // Closed and opened again the same day: still closed, and Settings has it in full
    await second.again();
    mockHere.keep = second.keep;
    const again = await renderScreen(<><OnToday /><RecoveryScreen /></>);
    expect(screen.getAllByText('Your earlier entries are erased on 6 January')).toHaveLength(1);
    expect(screen.getByText('Get them back')).toBeTruthy();
    expect(screen.queryByTestId('note-close')).toBeNull();
    await again.unmount();
    clock.now += DAY_MS;
    jest.setSystemTime(clock.now);
    const next = await renderScreen(<OnToday />);
    expect(await screen.findByTestId('note-close')).toBeTruthy();
    // Stopped on the other phone a moment after it was closed: that is news
    await closeIt();
    server.waits = { removalDue: null, emailChangeDue: null };
    await act(async () => void (await second.keep.come()));
    expect(await find('Your earlier entries are still there')).toBeTruthy();
    // Once the entries are back, nothing of it stays
    await act(async () => void (await second.keep.unlock(code)));
    expect(second.state).toMatchObject({ apart: null });
    await next.unmount();
  });

  it('says so when another device kept them, and doesn’t say it before the server has', async () => {
    const { second } = await withoutKey();
    await second.keep.startAgain();
    await second.keep.codeSaved();
    await renderScreen(<OnToday />);
    await act(async () => second.keep.state.setState({ apart: { own: true } }));
    expect(screen.getByText('You began again on this device')).toBeTruthy();
    expect(screen.queryByText(/still there/)).toBeNull();
    await act(async () => second.keep.state.setState({ apart: { due: null, own: true } }));
    expect(screen.getByText('Your earlier entries are still there')).toBeTruthy();
  });

  it('when another device opened the earlier entries again, this one says so and keeps what it has', async () => {
    const { server, second, code } = await withoutKey();
    await second.keep.startAgain();
    const third = await new Device(server).open();
    await third.keep.unlock(second.state.code!);
    await third.keep.send();
    await second.add('my unsent');
    await third.keep.unlock(code);
    await third.keep.send();
    await second.keep.send();
    await renderScreen(<Unlock />);
    expect(await find('Your entries moved')).toBeTruthy();
    await press('Keep these entries');
    await until(() => expect(second.standing).toBe('locked'));
    await second.keep.unlock(code);
    await second.keep.send();
    expect(await second.has()).toEqual(['one', 'unsent']);
  });

  it('the phone that has them: whoever did it by mistake finds a button that fits', async () => {
    const { server, phone, second } = await withoutKey();
    await second.keep.startAgain();
    mockHere.keep = phone.keep;
    const first = await renderScreen(<RemovalSheet />);
    expect(await find('Your entries will be erased on 6 January')).toBeTruthy();
    expect(screen.getByText(/If you didn’t mean this, or it wasn’t you, press “Keep my entries”/)).toBeTruthy();
    expect(screen.queryByText('It was me')).toBeNull();
    // Letting it go on says the day, and it is asked again at the next start
    await press('Erase them');
    expect(currentToast()?.message).toMatch(/^That happens on 6 January\./);
    expect(server.waits.removalDue).not.toBeNull();
    await first.unmount();
    await renderScreen(<RemovalSheet />);
    await press('Keep my entries');
    await until(() => expect(server.waits.removalDue).toBeNull());
    expect(await phone.has()).toEqual(['one']);
  });
});
