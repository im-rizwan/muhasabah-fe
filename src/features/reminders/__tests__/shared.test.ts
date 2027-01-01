import { sharedReminders, type SharedReminders } from '@/api/schemas';
import { Ledger, MemoryShelf, STRANGE } from '@/ledger/ledger';
import { merged } from '@/ledger/merge';
import { localServer } from '@/ledger/server';
import { settle } from '@/ledger/settle';
import { WORLD } from '@/ledger/world';
import { differs, hasToChoose, meet, meetPhones, mineEverywhere, namesOf, onlyHere, otherPhones, setHabitReminder, stayApart, theirsHere } from '../shared';
import { atLevel, levelOf } from '../levels';
import { readSettings, saveSettings, takeSettings } from '../settings';

/** One person's phones, each with its own files and its own copy of their records, which meet as the lockbox lets them. */
jest.useFakeTimers({ now: new Date(2026, 11, 31, 9, 0), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

const mockHere: { phone: Phone | null; ids: Record<string, string> } = { phone: null, ids: {} };
jest.mock('@/services/kv-storage', () => ({
  createKeyValueStorage: () => {
    const map = () => mockHere.phone!.files;
    return { getString: (k: string) => map().get(k), set: (k: string, v: string) => void map().set(k, v), remove: (k: string) => void map().delete(k), keys: () => [...map().keys()], clear: () => map().clear() };
  },
}));
jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => null, deviceFamily: () => mockHere.phone!.name }));
jest.mock('../../../../modules/reminders', () => ({ native: {} }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: jest.fn() }));
jest.mock('@/sync', () => ({
  defineOfflineMutation: (d: unknown) => d,
  outbox: { serverIdOf: (id: string) => mockHere.ids[id] ?? id, enqueue: (of: { request: (v: unknown) => { method: string; path: string; body: unknown } }, vars: unknown) => void mockHere.phone!.queue.push(of.request(vars)) },
}));

const ME = 'me';
class Phone {
  files = new Map<string, string>();
  queue: { method: string; path: string; body: unknown }[] = [];
  private constructor(readonly name: string, readonly ledger: Ledger) {}
  static make = async (name: string) => new Phone(name, await Ledger.open(new MemoryShelf()));
  ask = async (method: string, path: string, body?: unknown): Promise<SharedReminders> => {
    const { status, body: answer } = await localServer({ ledger: this.ledger, userId: ME, account: () => ({}), world: WORLD })({ method: method as 'GET', path, body });
    if (status !== 200) throw new Error(JSON.stringify(answer));
    return sharedReminders.parse((answer as { data: unknown }).data);
  };
  /** What is done on this phone, and then what the app does by itself while it is open. */
  async use<T>(does: () => T, ready = true): Promise<T> {
    jest.advanceTimersByTime(60_000);
    mockHere.phone = this;
    const result = does();
    await this.settles(ready);
    return result;
  }
  private async settles(ready: boolean) {
    for (let i = 0; i < 6; i++) {
      for (const sent of this.queue.splice(0)) await this.ask(sent.method, sent.path, sent.body);
      const shared = await this.ask('GET', '/reminders');
      const before = JSON.stringify([...this.files]);
      meet(ME, shared, ready);
      meetPhones(ME, shared, ready);
      if (!this.queue.length && before === JSON.stringify([...this.files])) return;
    }
    throw new Error('It goes on and on');
  }
  open = (ready = true) => this.use(() => undefined, ready);
  shared = () => this.ask('GET', '/reminders');
  settings() {
    mockHere.phone = this;
    return readSettings(ME);
  }
}
function exchange(a: Phone, b: Phone) {
  const all = (l: Ledger) => l.names().map((n) => [n, l.record(n)!] as const);
  const [ofA, ofB] = [all(a.ledger), all(b.ledger)];
  for (const [to, from] of [[b.ledger, ofA], [a.ledger, ofB]] as const) {
    for (const [name, record] of from) to.receive(name, to.record(name) ? merged(to.record(name)!, record) : record);
    settle(to, []);
  }
}
const WATER = 'cwater00001';
const TABLET = 'ctablet0001';
/** Someone with everything set up on their Android phone. */
async function setUp() {
  const old = await Phone.make('Android phone');
  await old.use(() => {
    saveSettings(ME, { on: true, offered: true, ...atLevel('close', readSettings(ME)), quiet: { from: '23:00', to: '06:00' } });
    setHabitReminder(ME, WATER, { way: 'SPREAD', n: 5 });
    saveSettings(ME, { own: { [TABLET]: { at: ['08:00', '20:00'], named: false } } });
  });
  return old;
}

describe('a new phone', () => {
  it('has everything they set, and only waits to be allowed', async () => {
    const [old, fresh] = [await setUp(), await Phone.make('iPhone')];
    exchange(old, fresh);
    await fresh.open();
    const s = fresh.settings();
    expect(levelOf(s)).toBe('close');
    expect(s).toMatchObject({ on: false, offered: false, quiet: { from: '23:00', to: '06:00' }, habits: { [WATER]: { way: 'SPREAD', n: 5 } }, own: { [TABLET]: { at: ['08:00', '20:00'], named: false } } });
    expect(namesOf(otherPhones(await fresh.shared()))).toBe('your Android phone');
    // It isn't counted among those that remind them until it does
    expect((await fresh.shared()).phones).toHaveLength(1);
  });

  it('never writes over the others before it knows what they have', async () => {
    const [old, fresh] = [await setUp(), await Phone.make('iPhone')];
    // Something is changed here while the records are still on their way
    await fresh.use(() => saveSettings(ME, { on: true, discreet: true }), false);
    expect((await fresh.shared()).how).toBeNull();
    exchange(old, fresh);
    await fresh.open();
    // It was set up by hand, so they are asked which it should be
    expect(hasToChoose(fresh.settings(), await fresh.shared())).toBe(true);
    expect(levelOf(old.settings())).toBe('close');
  });

  it('follows from then on, both ways', async () => {
    const [old, fresh] = [await setUp(), await Phone.make('iPhone')];
    exchange(old, fresh);
    await fresh.use(() => saveSettings(ME, { on: true }));
    await fresh.use(() => setHabitReminder(ME, WATER, { way: 'SPREAD', n: 3 }));
    await old.use(() => saveSettings(ME, { evening: { on: true, at: '20:15' } }));
    exchange(old, fresh);
    await old.open();
    await fresh.open();
    // Two changes made apart, to two things: both are kept, on both
    for (const phone of [old, fresh]) expect(phone.settings()).toMatchObject({ on: true, habits: { [WATER]: { n: 3 } }, evening: { at: '20:15' } });
    await old.use(() => setHabitReminder(ME, WATER, null));
    exchange(old, fresh);
    await fresh.open();
    expect(fresh.settings().habits).toEqual({});
  });

  it('can be the only one from now on, and the other says where they went', async () => {
    const [old, fresh] = [await setUp(), await Phone.make('iPhone')];
    exchange(old, fresh);
    await fresh.use(() => saveSettings(ME, { on: true }));
    await fresh.use(onlyHere);
    exchange(old, fresh);
    expect(old.settings().on).toBe(true);
    await old.open();
    expect(old.settings()).toMatchObject({ on: false, movedTo: 'your iPhone' });
    // And back on there, if they want: that is the later word
    await old.use(() => saveSettings(ME, { on: true }));
    exchange(old, fresh);
    await fresh.open();
    await old.open();
    expect([old.settings().on, fresh.settings().on]).toEqual([true, true]);
  });
});

describe('before any phone reminds them', () => {
  it('a habit’s own way is kept for the first that will, and nothing is said about the rest', async () => {
    const [here, phone] = [await Phone.make('iPhone'), await Phone.make('Android phone')];
    await here.use(() => setHabitReminder(ME, WATER, { way: 'SPREAD' }));
    expect(await here.shared()).toMatchObject({ how: null, habits: [{ id: WATER }], phones: [] });
    // Set up there meanwhile, in its own way, with a habit of its own
    await phone.use(() => {
      setHabitReminder(ME, 'cwalk000001', { way: 'EVE' });
      saveSettings(ME, { on: true, ...atLevel('few', readSettings(ME)) });
    });
    exchange(here, phone);
    await phone.open();
    await here.open();
    for (const p of [here, phone]) {
      expect(Object.keys(p.settings().habits).sort()).toEqual(['cwalk000001', WATER]);
      expect(levelOf(p.settings())).toBe('few');
      expect(hasToChoose(p.settings(), await p.shared())).toBe(false);
    }
    // Taken away again before reminders were ever on: it doesn't come back
    await here.use(() => setHabitReminder(ME, WATER, null));
    exchange(here, phone);
    await phone.open();
    expect(phone.settings().habits).toEqual({ cwalk000001: { way: 'EVE' } });
  });
});

describe('two phones that were set up differently before', () => {
  async function two() {
    const [a, b] = [await Phone.make('Android phone'), await Phone.make('iPhone')];
    // As the version before left them: nothing shared
    for (const [phone, level] of [[a, 'one'], [b, 'always']] as const) {
      mockHere.phone = phone;
      takeSettings(ME, { on: true, offered: true, told: true, ...atLevel(level, readSettings(ME)) });
    }
    await a.open();
    exchange(a, b);
    await b.open();
    return [a, b] as const;
  }
  it('each stay as they are until they say which it should be', async () => {
    const [a, b] = await two();
    expect([levelOf(a.settings()), levelOf(b.settings())]).toEqual(['one', 'always']);
    expect(hasToChoose(b.settings(), await b.shared())).toBe(true);
    expect(hasToChoose(a.settings(), await a.shared())).toBe(false);
  });
  it('this one’s on both', async () => {
    const [a, b] = await two();
    await b.use(() => mineEverywhere(ME));
    exchange(a, b);
    await a.open();
    expect([levelOf(a.settings()), levelOf(b.settings())]).toEqual(['always', 'always']);
  });
  it('the other’s on both', async () => {
    const [a, b] = await two();
    const shared = await b.shared();
    await b.use(() => theirsHere(ME, shared));
    expect(levelOf(b.settings())).toBe('one');
    expect(levelOf(a.settings())).toBe('one');
  });
  it('or different for good, and then nothing goes either way', async () => {
    const [a, b] = await two();
    await b.use(() => stayApart(ME));
    await b.use(() => saveSettings(ME, { discreet: true }));
    await a.use(() => saveSettings(ME, { night: true }));
    exchange(a, b);
    await b.open();
    await a.open();
    expect(b.settings()).toMatchObject({ discreet: true });
    expect(levelOf(b.settings())).toBe('always');
    expect(a.settings()).toMatchObject({ discreet: false, night: true });
    expect(hasToChoose(b.settings(), await b.shared())).toBe(false);
  });
});

it('a habit that was just made has two ids for a moment, and the reminders don’t go back and forth between them', async () => {
  const phone = await setUp();
  await phone.ask('PUT', '/reminders', { habits: [{ id: 'clocal00001', reminder: { way: 'SPREAD' } }] });
  await phone.open();
  // The habit is saved and has its own id; what was read before still names the other one
  mockHere.ids = { clocal00001: 'creal000001' };
  await phone.open();
  // Else it would be taken again at every look, and the app draws itself to a halt
  expect(differs(phone.settings(), await phone.shared())).toBe(false);
  mockHere.ids = {};
});

describe('between versions', () => {
  it('an app from before this keeps the record as it is and passes it on', async () => {
    const old = await setUp();
    const record = old.ledger.record('reminders/me')!;
    // To that app it is a strange one: kept beside the others, and read by this version after the update
    const shelf = new MemoryShelf();
    await shelf.save([{ name: `${STRANGE}reminders/me`, json: JSON.stringify(record) }]);
    const updated = await Ledger.open(shelf);
    expect(updated.record('reminders/me')).toEqual(record);
  });

  it('keeps what a newer app added, and doesn’t trip over a choice it doesn’t know', async () => {
    const old = await setUp();
    await old.ask('PUT', '/reminders', { how: { details: 'who-with', sound: 'birds', night: true }, habits: [{ id: 'cnewer00001', reminder: { way: 'MOON', phase: 2 } }] });
    jest.advanceTimersByTime(1000);
    await old.open();
    expect(old.settings()).toMatchObject({ details: 'where', night: true });
    expect(old.settings().habits.cnewer00001).toBeUndefined();
    await old.use(() => saveSettings(ME, { night: false }));
    const shared = await old.shared();
    expect(shared.how).toMatchObject({ details: 'who-with', sound: 'birds', night: false });
    expect(shared.habits).toContainEqual({ id: 'cnewer00001', reminder: { way: 'MOON', phase: 2 } });
  });
});

it('forgets a phone that hasn’t been used for a month', async () => {
  const [old, fresh] = [await setUp(), await Phone.make('iPhone')];
  exchange(old, fresh);
  await fresh.open();
  expect(otherPhones(await fresh.shared(), '2027-01-20')).toHaveLength(1);
  expect(otherPhones(await fresh.shared(), '2027-02-20')).toHaveLength(0);
});
