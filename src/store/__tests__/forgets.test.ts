import { renderHook } from '@testing-library/react-native';
import { webcrypto } from 'node:crypto';
import { authApi } from '@/api/auth';
import { http, request } from '@/api/client';
import { queryClient } from '@/api/query-client';
import { rhythmApi } from '@/api/rhythm';
import { memory } from '@/features/reminders/memory';
import { usePauseSettings } from '@/features/pause/settings';
import { useReminderSettings } from '@/features/reminders/settings';
import { fetchTodayTimes } from '@/features/prayer-times/queries';
import { logDailyPrayer } from '@/features/today/mutations';
import { useCountAhead } from '@/features/rhythm/ahead';
import { readAndKeep, savedInsights } from '@/features/rhythm/queries';
import { readAndKeep as keepList } from '@/features/worship/deviceCopy';
import { writeUnsavedCount } from '@/features/worship/dhikr';
import { keep } from '@/ledger/here';
import { MemoryShelf } from '@/ledger/ledger';
import { phone } from '@/services/__testutils__/pages';
import { lastKeptStore, tokenStore } from '@/services/tokens';
import { unfinished } from '@/services/unfinished';
import { outbox } from '@/sync';
import { FakeBackend } from '@/vault/__testutils__/backend';
import { useAuthStore } from '../auth';

/**
 * "This device forgets your key and your entries": a phone, whose files outlive
 * the app, with the app's own code for everything it keeps beside the records
 * (security review, 95).
 */
const mockNotes = new Map<string, string>();
const mockShelves = new Map<string, unknown>();
let mockKey: string | null = null;
/** What the phone refuses to remove now, as a full one does: 'key', 'entries' or a note's name. */
const mockRefused = new Set<string>();
const mockRemoved: string[] = [];
function mockRemove(what: string, really: () => unknown): void {
  if (mockRefused.has(what)) throw new Error(`Could not delete ${what}`);
  mockRemoved.push(what);
  really();
}
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('react-native-mmkv', () => jest.requireActual<typeof import('@/services/__testutils__/pages')>('@/services/__testutils__/pages').mmkv);
jest.mock('@/services/device-key', () => ({ deviceKey: () => 'k'.repeat(64) }));
/** What the app finds in a file, and what stands in its bytes. */
const fileOf = (id: string) => phone.files.get(`${id}.locked`)!;
jest.mock('@/services/secure-storage', () => ({
  secureStorage: { get: async (k: string) => mockNotes.get(k) ?? null, set: async (k: string, v: string) => void mockNotes.set(k, v), remove: async (k: string) => mockRemove(k, () => mockNotes.delete(k)) },
}));
jest.mock('@/vault/device-cipher', () => ({ deviceCipher: () => (jest.requireActual('@/vault/webCipher') as typeof import('@/vault/webCipher')).webCipher(jest.requireActual<typeof import('node:crypto')>('node:crypto').webcrypto as never) }));
jest.mock('@/vault/key-store', () => ({
  keyStore: (cipher: never) => (jest.requireActual('@/vault/held') as typeof import('@/vault/held')).phoneKeyStore(cipher, { get: async () => mockKey, set: async (v: string) => void (mockKey = v), remove: async () => mockRemove('key', () => (mockKey = null)) }),
}));
jest.mock('@/ledger/shelf', () => ({
  openShelf: async (id: string) => {
    const { MemoryShelf: Shelf } = jest.requireActual('@/ledger/ledger') as { MemoryShelf: typeof MemoryShelf };
    const shelf = mockShelves.get(id) ?? new Shelf();
    mockShelves.set(id, shelf);
    return Object.assign(shelf as object, { close: async () => undefined });
  },
  removeShelf: async (id: string) => mockRemove('entries', () => mockShelves.delete(id)),
}));

const EMAIL = 'someone@example.org';
const PASSWORD = 'Correct-horse-9';
const [START, END] = ['2026-12-01', '2026-12-27'];
const auth = () => useAuthStore.getState();
let backend: FakeBackend;
let me = '';

/** Everything in the app's own files but the statuses, which are everyone's, and what waits to be sent. */
const left = () => [...phone.files].flatMap(([id, { map }]) => (['reference.locked', 'muhasabah.sync.locked', 'leaving.locked'].includes(id) ? [] : [...map.keys()].map((key) => `${id.replace('.locked', '')}/${key}`))).sort();
/** The files that still hold their words, whether or not the app finds them. */
const words = () => [...phone.files].filter(([, file]) => /qzdhikr|PRAYED_ON|"owner":"/.test(file.bytes)).map(([id]) => id);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pray = (prayerName: string) => request('POST /tracking/prayers/daily', { body: { prayerName, prayerStatusId: 'PRAYED_ON_TIME', date: END } as never });

/** What a day of use leaves on the phone, by the app's own ways. */
async function use() {
  await readAndKeep(START, END);
  await keepList('dhikr-types', 'account', () => request('GET /customization/dhikr-types' as never));
  writeUnsavedCount({ typeId: 'x', typeName: 'qzdhikr', count: 21 });
  await fetchTodayTimes();
  memory.setBasis(me, { place: {}, config: null, times: null, routine: [], today: null, done: [] } as never);
  memory.addAnswer(me, { tap: 't', kind: 'prayer', date: END, clientId: 'c' });
  useReminderSettings.getState().load(me);
  useReminderSettings.getState().change({ on: true });
  usePauseSettings.getState().load(me);
  usePauseSettings.getState().change({ on: true, apps: { 'com.instagram.android': 'Instagram' }, words: 'qzdhikr' });
}
const FULL = () => [`pause/settings.${me}`, 'prayer-times/today-times', `reminders/answers.${me}`, `reminders/basis.${me}`, `reminders/settings.${me}`, `rhythm-insights/${START}_${END}`, 'rhythm-insights/index', 'worship-lists/dhikr-types', 'worship/dhikr.counter'].sort();

beforeEach(async () => {
  Object.defineProperty(globalThis, 'crypto', { value: globalThis.crypto ?? webcrypto, configurable: true });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  mockRefused.clear();
  await keep.close();
  await tokenStore.clear();
  queryClient.clear();
  phone.room = Infinity;
  for (const file of phone.files.values()) file.clearAll();
  for (const kept of [mockNotes, mockShelves]) kept.clear();
  mockKey = null;
  useReminderSettings.setState({ userId: null });
  usePauseSettings.setState({ userId: null });
  backend = new FakeBackend(EMAIL, PASSWORD);
  http.defaults.adapter = backend.adapter;
  await auth().startSession(await authApi.verifyEmail(EMAIL, '123456'));
  me = auth().user!.id;
  expect(keep.state.getState().standing).toBe('open');
  await request('POST /users/onboarding', { body: { displayName: 'Zubaydah', age: 35, city: 'Pune', country: 'India', latitude: 18.5273, longitude: 73.8561 } });
  await request('PUT /prayer-times/config', { body: { calculationMode: 'AUTOMATIC', apiMethod: 'KARACHI', asrMethod: 'HANAFI' } as never });
  await pray('FAJR');
  await keep.send();
  await use();
  expect(left()).toEqual(FULL());
});
afterEach(() => {
  jest.restoreAllMocks();
  outbox.clear();
});

describe('nothing is left', () => {
  it('after signing out, but how they want to be reminded', async () => {
    await auth().signOut();
    expect(auth().status).toBe('signedOut');
    expect(left()).toEqual([`reminders/settings.${me}`]);
    // And nothing comes back with the password alone
    await auth().startSession(await authApi.login(EMAIL, PASSWORD));
    expect(keep.state.getState().standing).toBe('locked');
    expect(savedInsights(START, END)).toBeUndefined();
  });

  describe.each([
    ['signing out', () => auth().signOut(), 'locked'],
    ['deleting the account', () => ((backend.deleted = true), auth().forgetAccount()), null],
  ])('in the middle of %s', (_what, leave, after) => {
    it.each([
      ['the app is started once more', () => auth().boot()],
      ['their profile is answered', async () => {
        await new Promise<void>((closed) => keep.state.subscribe(({ standing }) => standing === 'closed' && closed()));
        auth().setUser({ ...auth().user!, city: 'Delhi' });
      }],
    ])('%s', async (_, meanwhile) => {
      await Promise.all([leave(), meanwhile()]);
      await wait(50);
      expect([auth().status, keep.has(me), keep.state.getState().standing, mockKey, mockShelves.size]).toEqual(['signedOut', false, 'closed', null, 0]);
      if (!after) return;
      await auth().startSession(await authApi.login(EMAIL, PASSWORD));
      expect(keep.state.getState().standing).toBe(after);
    });
  });

  // Security review, 104
  it('after signing out on a phone with no room left, and the old words go at the next start', async () => {
    expect(words()).not.toEqual([]);
    phone.room = 0;
    await auth().signOut();
    expect([auth().status, mockKey, mockShelves.size]).toEqual(['signedOut', null, 0]);
    expect(left()).toEqual([`reminders/settings.${me}`]);
    phone.room = Infinity;
    useAuthStore.setState({ status: 'booting' });
    await auth().boot();
    expect(left()).toEqual([`reminders/settings.${me}`]);
    expect(words()).toEqual([]);
  });

  it('after deleting the account on a phone with no room left', async () => {
    phone.room = 0;
    await auth().forgetAccount();
    expect([auth().status, mockKey, mockShelves.size]).toEqual(['signedOut', null, 0]);
    expect(left()).toEqual([]);
  });

  // Security review, 105
  describe('when the phone refuses to remove something', () => {
    const TOKENS = ['muhasabah.accessToken', 'muhasabah.refreshToken', 'muhasabah.sessionUser'];
    const here = () => ({ key: !!mockKey, entries: mockShelves.size > 0, notes: [...mockNotes.keys()].filter((k) => k !== 'muhasabah.lastEmail' && k !== 'muhasabah.lastActiveAt') });
    const GONE = { key: false, entries: false, notes: [] };
    beforeEach(() => void (mockRemoved.length = 0));

    it('the entries go before the key, whose removal needs room that they leave', async () => {
      await auth().signOut();
      expect(mockRemoved.slice(0, 2)).toEqual(['entries', 'key']);
    });

    it.each([
      ['key', { key: true, entries: false }],
      ['entries', { key: false, entries: true }],
      ['muhasabah.lastKept', { key: false, entries: false }],
      ['muhasabah.accessToken', { key: false, entries: false }],
    ])('signing out: %s. The rest goes, it says so, and pressing again does what is left', async (what, stays) => {
      mockRefused.add(what);
      await expect(auth().signOut()).rejects.toThrow(what);
      expect(auth().status).toBe('signedIn');
      expect(here()).toMatchObject(stays);
      // Still refused: it says so again, and doesn't act as if it had worked
      await expect(auth().signOut()).rejects.toThrow(what);
      expect(here()).toMatchObject(stays);
      mockRefused.clear();
      await auth().signOut();
      expect(auth().status).toBe('signedOut');
      expect(here()).toEqual(GONE);
    });

    it('signing out: the server hears of it also when the tokens can’t be removed', async () => {
      const told = jest.spyOn(authApi, 'logout');
      for (const name of TOKENS) mockRefused.add(name);
      await expect(auth().signOut()).rejects.toThrow('Token');
      expect(told).toHaveBeenCalledTimes(1);
    });

    it.each(['key', 'entries', 'muhasabah.lastKept', ...TOKENS, 'muhasabah.lastEmail', 'muhasabah.lastActiveAt'])('deleting the account: %s. All the rest goes, nobody stays signed in, and it can be tried again', async (what) => {
      mockRefused.add(what);
      await expect(auth().forgetAccount()).rejects.toThrow(what);
      expect(auth()).toMatchObject({ status: 'signedOut', user: null, lastEmail: null });
      expect([...(mockKey ? ['key'] : []), ...(mockShelves.size ? ['entries'] : []), ...mockNotes.keys()]).toEqual([what]);
      expect(left()).toEqual([]);
      mockRefused.clear();
      await auth().forgetAccount();
      expect(here()).toEqual(GONE);
      expect(mockNotes.size).toBe(0);
    });

    /** The app is closed, and opened again: only what is on the phone is left of before. */
    const restart = async () => {
      await keep.close();
      (keep as unknown as { leaving: Map<string, unknown> }).leaving.clear();
      useAuthStore.setState({ status: 'booting', user: null, lastEmail: null });
      await auth().boot();
    };

    it.each(['key', 'entries', 'muhasabah.lastKept', ...TOKENS, 'muhasabah.lastEmail', 'muhasabah.lastActiveAt'])('deleting the account: %s, and they close the app. The next start does the rest, once the phone lets it', async (what) => {
      mockRefused.add(what);
      await expect(auth().forgetAccount()).rejects.toThrow(what);
      await restart();
      expect(auth().status).toBe('signedOut');
      mockRefused.clear();
      await restart();
      expect(auth()).toMatchObject({ status: 'signedOut', lastEmail: null });
      expect([mockKey, mockShelves.size, mockNotes.size]).toEqual([null, 0, 0]);
      expect(unfinished.all()).toEqual([]);
      expect(left()).toEqual([]);
    });

    it.each(['key', 'entries', 'muhasabah.lastKept', ...TOKENS])('signing out: %s, and they close the app. The next start signs them out', async (what) => {
      mockRefused.add(what);
      await expect(auth().signOut()).rejects.toThrow(what);
      mockRefused.clear();
      await restart();
      expect(auth().status).toBe('signedOut');
      expect(here()).toEqual(GONE);
      expect(unfinished.all()).toEqual([]);
    });

    // Security review, 106
    it('signing out with something that wasn’t sent: it stays, however often the phone refuses the tokens', async () => {
      backend.offline = true;
      await pray('ASR');
      mockRefused.add('muhasabah.accessToken');
      const kept = () => ({ key: !!mockKey, entries: mockShelves.size > 0, whose: mockNotes.get('muhasabah.lastKept') });
      await expect(auth().signOut({ local: true })).rejects.toThrow('Token');
      await expect(auth().signOut({ local: true })).rejects.toThrow('Token');
      expect(kept()).toEqual({ key: true, entries: true, whose: me });
      mockRefused.clear();
      await restart();
      expect(auth().status).toBe('signedOut');
      expect(kept()).toEqual({ key: true, entries: true, whose: me });
      expect(left()).toEqual(FULL());
      backend.offline = false;
      await auth().startSession(await authApi.login(EMAIL, PASSWORD));
      expect(keep.state.getState()).toMatchObject({ standing: 'open' });
      await keep.send();
      expect(keep.state.getState().waiting).toBe(0);
    });

    it('and goes once they say that it may', async () => {
      backend.offline = true;
      await pray('ASR');
      mockRefused.add('muhasabah.accessToken');
      await expect(auth().signOut({ local: true })).rejects.toThrow('Token');
      mockRefused.clear();
      await auth().signOut({ local: true, losing: true });
      expect(here()).toEqual(GONE);
    });

    it('somebody else signed in meanwhile stays signed in, and keeps everything', async () => {
      mockRefused.add('key');
      await expect(auth().forgetAccount()).rejects.toThrow('key');
      mockRefused.clear();
      const old = mockKey;
      // The key of these tests has one place for everyone; a phone has one for each
      mockKey = null;
      backend = new FakeBackend('other@example.org', PASSWORD);
      http.defaults.adapter = backend.adapter;
      const answer = await authApi.verifyEmail('other@example.org', '123456');
      const other = { ...answer.user, id: 'other' };
      jest.spyOn(authApi, 'session').mockResolvedValue(other as never);
      await auth().startSession({ ...answer, user: other });
      expect(unfinished.all()).toEqual([[me, { records: true, stays: false, session: false, deleted: true }]]);
      writeUnsavedCount({ typeId: 'x', typeName: 'qzdhikr', count: 7 });
      expect(old).not.toBeNull();
      jest.spyOn(keep, 'finish').mockResolvedValue(undefined);
      await restart();
      expect(keep.finish).toHaveBeenCalledWith(me);
      expect(auth()).toMatchObject({ status: 'signedIn', lastEmail: 'other@example.org' });
      expect(left()).toContain('worship/dhikr.counter');
      expect(unfinished.all()).toEqual([]);
    });

    it('signing in again as the same person ends it: nothing of theirs goes at the next start', async () => {
      mockRefused.add('muhasabah.accessToken');
      await expect(auth().signOut()).rejects.toThrow('Token');
      mockRefused.clear();
      await auth().startSession(await authApi.login(EMAIL, PASSWORD));
      expect(unfinished.all()).toEqual([]);
      await restart();
      expect(auth().status).toBe('signedIn');
    });

    // Security review, 107
    it('they stay after all, and what they log offline is there at the next start', async () => {
      for (const what of ['key', 'entries', ...TOKENS]) mockRefused.add(what);
      await expect(auth().signOut()).rejects.toThrow();
      mockRefused.clear();
      expect(unfinished.all()).toHaveLength(1);
      // A change of theirs opens the entries again
      auth().setUser({ ...auth().user!, city: 'Mumbai' });
      await wait(50);
      expect(keep.state.getState().standing).toBe('open');
      expect(unfinished.all()).toEqual([]);
      backend.offline = true;
      await pray('ASR');
      await pray('MAGHRIB');
      await restart();
      expect([auth().status, keep.state.getState().standing]).toEqual(['signedIn', 'open']);
      expect(keep.state.getState().waiting).toBe(1);
      expect((await request('GET /tracking/prayers/daily', { query: { limit: 10 } as never })).items.map((p) => p.prayerName).sort()).toEqual(['ASR', 'FAJR', 'MAGHRIB']);
    });

    it('the entries can’t be read for a moment while signing out: nothing went, and nothing goes at the next start', async () => {
      backend.offline = true;
      await pray('ASR');
      const { ledger } = keep as unknown as { ledger: { turn: (work: () => Promise<unknown>) => Promise<unknown> } };
      const turn = jest.spyOn(ledger, 'turn').mockRejectedValue(new Error('disk I/O error'));
      await expect(auth().signOut()).rejects.toThrow('disk');
      turn.mockRestore();
      expect(unfinished.all()).toEqual([]);
      await restart();
      expect([auth().status, keep.state.getState().standing, keep.state.getState().waiting]).toEqual(['signedIn', 'open', 1]);
    });

    it('deleting the account does without reading them', async () => {
      const { ledger } = keep as unknown as { ledger: { turn: (work: () => Promise<unknown>) => Promise<unknown> } };
      jest.spyOn(ledger, 'turn').mockRejectedValue(new Error('disk I/O error'));
      await auth().forgetAccount().catch(() => undefined);
      expect([mockKey, mockShelves.size]).toEqual([null, 0]);
    });

    // Security review, 113
    it('the session ended and the phone kept the sign-in: "Sign out" after that takes the entries too', async () => {
      mockRefused.add('muhasabah.accessToken');
      await expect(auth().signOut({ local: true, keepEntries: true })).rejects.toThrow('Token');
      expect(here()).toMatchObject({ key: true, entries: true });
      mockRefused.clear();
      await auth().signOut();
      expect(here()).toEqual(GONE);
      expect([auth().status, unfinished.all()]).toEqual(['signedOut', []]);
    });

    it('the phone refuses again at the next start: they are signed out all the same, and nothing of theirs is opened', async () => {
      mockRefused.add('muhasabah.accessToken');
      await expect(auth().signOut()).rejects.toThrow('Token');
      await restart();
      expect([auth().status, keep.state.getState().standing, mockShelves.size]).toEqual(['signedOut', 'closed', 0]);
      expect(unfinished.all()).toHaveLength(1);
    });

    it('what is asked again takes nothing of someone who has signed in again since', async () => {
      mockRefused.add('key');
      await expect(auth().forgetAccount()).rejects.toThrow('key');
      mockRefused.clear();
      await auth().startSession(await authApi.login(EMAIL, PASSWORD));
      await keep.close();
      await keep.leave({ tryFirst: false });
      expect(here()).toMatchObject({ key: true, entries: true });
    });
  });

  it('after signing out everywhere', async () => {
    await auth().signOut({ reason: 'everywhere', local: true });
    expect(left()).toEqual([`reminders/settings.${me}`]);
  });

  it('after deleting the account, not even that', async () => {
    await auth().forgetAccount();
    expect(left()).toEqual([]);
  });

  it('when something couldn’t be sent and they said that it may go', async () => {
    backend.offline = true;
    await pray('ASR');
    await auth().signOut({ losing: true });
    expect(left()).toEqual([`reminders/settings.${me}`]);
  });
});

describe('what was still being read when they left', () => {
  /** The answer comes at `when`. Until then every reader waits. */
  function slow() {
    const real = rhythmApi.insights;
    let come!: () => void;
    const held = new Promise<void>((r) => (come = r));
    jest.spyOn(rhythmApi, 'insights').mockImplementation(async (...args) => {
      const answer = await real(...args);
      await held;
      return answer;
    });
    return come;
  }

  it('isn’t kept when it comes while the server is still being told', async () => {
    const come = slow();
    const counting = readAndKeep(START, END);
    const real = backend.adapter;
    let status = '';
    http.defaults.adapter = async (config) => {
      if (config.url?.includes('logout')) {
        // The records are gone, and the app still knows who it was
        status = auth().status;
        come();
        await counting;
        memory.setBasis(me, {} as never);
        writeUnsavedCount({ typeId: 'x', count: 22 });
        await wait(20);
      }
      return real(config);
    };
    await auth().signOut();
    expect(status).toBe('signedIn');
    expect(left()).toEqual([`reminders/settings.${me}`]);
  });

  it('isn’t kept when it comes afterwards, nor after the account is deleted', async () => {
    const come = slow();
    const counting = readAndKeep(START, END);
    await auth().forgetAccount();
    come();
    await counting;
    expect(left()).toEqual([]);
  });

  it('isn’t kept after signing out and in again as the same person', async () => {
    const come = slow();
    const counting = readAndKeep(START, END);
    await auth().signOut();
    await auth().startSession(await authApi.login(EMAIL, PASSWORD));
    come();
    await counting;
    expect(left()).toEqual([`reminders/settings.${me}`]);
  });

  it('Rhythm’s count after a log doesn’t begin once they left', async () => {
    const { unmount } = await renderHook(() => useCountAhead());
    const asked = jest.spyOn(rhythmApi, 'insights');
    outbox.attach(me);
    const log = (prayerName: 'ASR' | 'ISHA') => outbox.enqueue(logDailyPrayer, { date: END, prayerName, prayerStatusId: 'PRAYED_ON_TIME', statusName: 'PRAYED_ON_TIME' });
    log('ASR');
    await wait(600);
    expect(asked).toHaveBeenCalledTimes(1);
    // The last log is still being saved when they sign out: signing out sends it, and 350 ms later Rhythm would be counted
    log('ISHA');
    await auth().signOut();
    await wait(600);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(left()).toEqual([`reminders/settings.${me}`]);
    await unmount();
  });
});

describe('at the start', () => {
  const started = async () => {
    await keep.close();
    (tokenStore as { load(): Promise<unknown> }).load();
    useAuthStore.setState({ status: 'booting', user: null });
    await auth().boot();
  };
  const stranger = () => {
    fileOf('worship').set('dhikr.counter', JSON.stringify({ owner: 'other', typeName: 'qzdhikr', count: 5 }));
    fileOf('rhythm-insights').set('2026-01-01_2026-01-31', JSON.stringify({ owner: 'other', data: {} }));
    fileOf('reminders').set('basis.other', '{}');
  };

  it('what an earlier version left is removed when nobody is signed in', async () => {
    // As 1.0.0 signed out: the key, the records and the session go, and these files stay
    const kept = [...phone.files].map(([id, { map }]) => [id, new Map(map)] as const);
    await auth().signOut();
    for (const [id, map] of kept) map.forEach((v, k) => phone.files.get(id)!.set(k, v));
    expect(left()).toEqual(FULL());
    await started();
    expect(auth().status).toBe('signedOut');
    expect(left()).toEqual([`reminders/settings.${me}`]);
  });

  it('and when somebody else is, while their own stay', async () => {
    stranger();
    await started();
    expect(auth().status).toBe('signedIn');
    expect(left()).toEqual(FULL().filter((key) => key !== 'worship/dhikr.counter'));
    expect(savedInsights(START, END)).toBeDefined();
  });

  it('with the password only, on a phone where an earlier version left them', async () => {
    const kept = [...phone.files].map(([id, { map }]) => [id, new Map(map)] as const);
    await auth().signOut();
    for (const [id, map] of kept) map.forEach((v, k) => phone.files.get(id)!.set(k, v));
    await auth().startSession(await authApi.login(EMAIL, PASSWORD));
    expect(keep.state.getState().standing).toBe('locked');
    expect(savedInsights(START, END)).toBeUndefined();
    expect(left()).toEqual([`reminders/settings.${me}`]);
  });
});

describe('from nothing', () => {
  it('whoever erases their history doesn’t get the old numbers, also not from a count that was under way', async () => {
    const real = rhythmApi.insights;
    let come!: () => void;
    const held = new Promise<void>((r) => (come = r));
    const spy = jest.spyOn(rhythmApi, 'insights').mockImplementation(async (...args) => {
      const answer = await real(...args);
      await held;
      return answer;
    });
    const counting = readAndKeep(START, END);
    await keep.confirm(PASSWORD);
    expect(await keep.startAgain()).toBeNull();
    come();
    await counting;
    expect(savedInsights(START, END)).toBeUndefined();
    expect(left()).toEqual([`reminders/settings.${me}`]);
    // What they do from here on is kept again
    spy.mockRestore();
    await readAndKeep(START, END);
    expect(savedInsights(START, END)).toBeDefined();
  });

  it('whoever starts again without the code doesn’t either', async () => {
    const kept = [...phone.files].map(([id, { map }]) => [id, new Map(map)] as const);
    await auth().signOut();
    for (const [id, map] of kept) map.forEach((v, k) => phone.files.get(id)!.set(k, v));
    await auth().startSession(await authApi.login(EMAIL, PASSWORD));
    await keep.confirm(PASSWORD);
    expect(await keep.startAgain()).toMatch(/^2027-/);
    expect(keep.state.getState()).toMatchObject({ standing: 'open', apart: { due: expect.any(String) } });
    expect(savedInsights(START, END)).toBeUndefined();
    await readAndKeep(START, END);
    expect(savedInsights(START, END)).toBeDefined();
  });
});

describe('the records stay, locked, and so may these', () => {
  it('when something couldn’t be sent and nobody said that it may go', async () => {
    backend.offline = true;
    await pray('ASR');
    await auth().signOut({ local: true });
    expect(mockKey).not.toBeNull();
    expect(await lastKeptStore.get()).toBe(me);
    expect(left()).toEqual(FULL());
  });

  it('when the server ended the session, also at the next start', async () => {
    await auth().signOut({ local: true, keepEntries: true });
    expect(left()).toEqual(FULL());
    useAuthStore.setState({ status: 'booting', user: null });
    await auth().boot();
    expect(auth().status).toBe('signedOut');
    expect(left()).toEqual(FULL());
    // Signed in again: everything is where it was
    await auth().startSession(await authApi.login(EMAIL, PASSWORD));
    expect(keep.state.getState().standing).toBe('open');
    expect(savedInsights(START, END)).toBeDefined();
  });
});
