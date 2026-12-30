import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { ACCOUNT, clock, Device } from '../__testutils__/device';

const NOW = clock.now;
const JOIN = { displayName: 'Ayesha', age: 30, city: 'Pune', country: 'India', latitude: 18.52, longitude: 73.86 };

beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
afterEach(() => jest.useRealTimers());

async function first(server = new FakeAccount()) {
  const phone = new Device(server);
  await phone.keep.open(ACCOUNT);
  await phone.ask('POST', '/users/onboarding', JOIN);
  await phone.pray('FAJR');
  await phone.keep.send();
  return { server, phone };
}

test('a new account on a phone: open at once, and what is logged arrives locked', async () => {
  const { server, phone } = await first();
  expect(phone.standing).toBe('open');
  expect(phone.keep.state.getState()).toMatchObject({ waiting: 0, sentAt: NOW, hasKey: true, failed: false });
  expect(phone.keep.person()).toMatchObject({ id: 'u1', email: 'a@b.c', displayName: 'Ayesha', isOnboarded: true, city: 'Pune' });
  // A box is thousands of random letters, in which "Pune" turns up by chance: looked for in its bytes
  const seen = server.seen.join().replace(/[A-Za-z0-9+/]{200,}=*/g, (box) => Buffer.from(box, 'base64').toString('latin1'));
  expect(seen).not.toMatch(/Ayesha|Pune|FAJR/);
});

test('without internet everything still works, also after a restart, and is sent later', async () => {
  const { server, phone } = await first();
  server.offline = true;
  await phone.pray('ASR');
  await phone.keep.send();
  expect(phone.keep.state.getState()).toMatchObject({ failed: true, waiting: 1 });
  phone.start();
  await phone.keep.open(ACCOUNT);
  expect(phone.standing).toBe('open');
  expect(await phone.prayers()).toEqual(['ASR', 'FAJR']);
  server.offline = false;
  await phone.keep.send();
  expect(phone.keep.state.getState()).toMatchObject({ failed: false, waiting: 0 });
});

test('a second phone is locked until the code, and then has everything', async () => {
  const { server, phone } = await first();
  const second = new Device(server);
  await second.keep.open(ACCOUNT);
  expect(second.standing).toBe('locked');
  expect(await second.keep.unlock('ABCD')).toEqual({ ok: false, why: 'short' });
  await second.keep.send();
  const { code } = await phone.keep.leaveKey();
  expect(await second.keep.unlock(code)).toMatchObject({ ok: true });
  await second.keep.send();
  expect(second.standing).toBe('open');
  expect(second.keep.person().isOnboarded).toBe(true);
  expect(await second.prayers()).toEqual(['FAJR']);
  await second.pray('ISHA');
  await second.keep.send();
  const before = phone.changed;
  await phone.keep.send();
  expect(phone.changed).toBe(before + 1);
  expect(await phone.prayers()).toEqual(['FAJR', 'ISHA']);
});

test('the internet goes while a new phone fetches: it says so and goes on by itself', async () => {
  const { server, phone } = await first();
  const second = new Device(server);
  await second.keep.open(ACCOUNT);
  server.offline = true;
  await second.keep.unlock(phone.firstCode);
  await second.keep.send();
  expect(second.keep.state.getState()).toMatchObject({ standing: 'arriving', failed: true });
  server.offline = false;
  await jest.advanceTimersByTimeAsync(5_000);
  await second.keep.send();
  expect(second.standing).toBe('open');
});

test('signing up without the server: it waits, and goes on when asked again', async () => {
  const server = new FakeAccount();
  const phone = new Device(server);
  server.lose = 'before';
  await phone.keep.open(ACCOUNT);
  expect(phone.keep.state.getState()).toMatchObject({ standing: 'asking', failed: true });
  await phone.keep.come();
  expect(phone.standing).toBe('open');
});

test('a browser that makes the first key is open at once, and remembers that nobody has a code', async () => {
  const server = new FakeAccount();
  const browser = await new Device(server, true).open();
  expect(browser.state).toMatchObject({ standing: 'open', code: null, codeMark: 'unseen', codeKept: false, hasKey: false, toLose: false });
  await browser.pray('FAJR');
  expect(browser.state.toLose).toBe(true);
  await browser.again();
  expect(browser.state).toMatchObject({ standing: 'open', codeMark: 'unseen', toLose: true });
});

test('on a computer that others use, nothing is left when the tab is closed', async () => {
  const { server, phone } = await first();
  const browser = new Device(server, true);
  await browser.keep.open(ACCOUNT);
  await browser.keep.unlock((await phone.keep.leaveKey()).code, { forNow: true });
  await browser.keep.send();
  expect(await browser.prayers()).toEqual(['FAJR']);
  expect(browser.shelves.size).toBe(0);
});

test('signed out by the server, a phone keeps its key and what waits; signed out by the person, it forgets both', async () => {
  const { server, phone } = await first();
  server.offline = true;
  await phone.pray('ASR');
  await phone.keep.close();
  await expect(phone.pray('ISHA')).rejects.toThrow();
  await phone.keep.open(ACCOUNT);
  expect(phone.standing).toBe('open');
  server.offline = false;
  await phone.keep.leave({ tryFirst: true });
  expect(phone.key).toBeNull();
  expect(phone.shelves.size).toBe(0);
  // It was sent before
  const second = new Device(server);
  await second.keep.open(ACCOUNT);
  expect(second.standing).toBe('locked');
});

test('start again: gone at once with the key, and another device hears of it instead of sending its copy back', async () => {
  const { server, phone } = await first();
  const second = new Device(server);
  await second.keep.open(ACCOUNT);
  await second.keep.unlock((await phone.keep.leaveKey()).code);
  await second.keep.send();
  expect(await phone.keep.startAgain()).toBeNull();
  expect(phone.standing).toBe('open');
  expect(phone.keep.person().isOnboarded).toBe(false);
  await second.keep.send();
  expect(second.standing).toBe('erased');
  // Its old copy goes, because they say so
  await second.keep.over();
  expect(second.standing).toBe('locked');
  await second.keep.unlock(phone.firstCode);
  await second.keep.send();
  expect(second.keep.person().isOnboarded).toBe(false);
});

/** With a server that has it, they get a vault beside the one that waits: start-again.test.ts. */
test('without the key, starting again waits, and with an earlier server this phone works by itself until then', async () => {
  const { server, phone } = await first();
  server.mostBeside = null;
  const second = new Device(server);
  await second.keep.open(ACCOUNT);
  expect(await second.keep.startAgain()).toBe('2027-01-06T10:00:00.000Z');
  expect(second.keep.state.getState()).toMatchObject({ standing: 'open', apart: { due: '2027-01-06T10:00:00.000Z' } });
  expect(second.keep.person().isOnboarded).toBe(false);
  await second.pray('ISHA');
  // Without the internet too
  second.start();
  server.lose = 'before';
  await second.keep.open(ACCOUNT);
  expect(second.standing).toBe('open');
  expect(await second.prayers()).toEqual(['ISHA']);
  expect(server.vault).not.toBeNull();
  await phone.keep.send();
  expect(await phone.prayers()).toEqual(['FAJR']);

  // The day has come: what they logged meanwhile goes into a vault of its own
  server.vault = null;
  await second.keep.come();
  await second.keep.send();
  expect(second.keep.state.getState()).toMatchObject({ standing: 'open', apart: null, waiting: 0 });
  const third = new Device(server);
  await third.keep.open(ACCOUNT);
  await third.keep.unlock(second.firstCode);
  await third.keep.send();
  expect(await third.prayers()).toEqual(['ISHA']);
});

test('they find their code after all: both histories are one', async () => {
  const { server, phone } = await first();
  const code = phone.firstCode;
  const second = new Device(server);
  await second.keep.open(ACCOUNT);
  await second.keep.startAgain();
  await second.pray('ISHA');
  await second.keep.unlock(code);
  await second.keep.send();
  expect(second.keep.state.getState()).toMatchObject({ standing: 'open', apart: null });
  expect(await second.prayers()).toEqual(['FAJR', 'ISHA']);
});

test('a phone with the key hears that something waits, and stops it', async () => {
  const { server, phone } = await first();
  const thief = new Device(server);
  await thief.keep.open(ACCOUNT);
  await thief.keep.startAgain();
  const held = JSON.parse(phone.key!) as { vaultId: string };
  expect((await phone.keep.waits())?.removalDue).toBe('2027-01-06T10:00:00.000Z');
  expect(held.vaultId).toBe(server.vault!.vaultId);
  await phone.keep.stop();
  expect(await phone.keep.waits()).toBeNull();
});

// Security review, 109: a save that only reading makes says when someone reads, and for how long
describe('where someone is reading is never a save of its own', () => {
  const place = (phone: Device, verse: number) => phone.ask('PUT', '/quran/place', { surah: 67, verse, date: '2026-12-23' });
  const verses = async (phone: Device): Promise<number[]> => ((await phone.ask('GET', '/quran/kept')).data.places as { verse: number }[]).map((p) => p.verse);
  // Two things made at once would be in either order, which is a difference of its own
  beforeEach(() => void (clock.now = NOW));
  afterEach(() => void (clock.now = NOW));
  const two = async () => {
    const { server, phone } = await first();
    const other = new Device(server);
    await other.keep.open(ACCOUNT);
    await other.keep.unlock((await phone.keep.leaveKey()).code);
    await other.keep.send();
    await phone.keep.send();
    return { server, phone, other };
  };

  test('not while they read, not when they leave the app, and not at the next start', async () => {
    const { server, phone } = await first();
    const saves = server.seen.length;
    await place(phone, 1);
    await jest.advanceTimersByTimeAsync(10_000);
    await place(phone, 2);
    // Every minute it still asks for news, and as they leave
    await phone.keep.send();
    await phone.keep.send();
    expect([server.seen.length, phone.state.waiting]).toEqual([saves, 0]);
    phone.start();
    await phone.keep.open(ACCOUNT);
    await phone.keep.send();
    expect(await verses(phone)).toContain(2);
    expect([server.seen.length, phone.state.waiting]).toEqual([saves, 0]);
  });

  test('the next thing they do takes it along, and after that it rests again', async () => {
    const { server, phone, other } = await two();
    await place(phone, 3);
    await phone.pray('ASR');
    expect(phone.state.waiting).toBe(1);
    await phone.keep.send();
    await other.keep.send();
    expect(await verses(other)).toEqual([3]);
    const saves = server.seen.length;
    await place(phone, 4);
    await phone.keep.send();
    expect([server.seen.length, phone.state.waiting]).toEqual([saves, 0]);
  });

  test('something logged first, and read on after it: both go', async () => {
    const { phone, other } = await two();
    await phone.pray('ASR');
    await place(phone, 5);
    expect(phone.state.waiting).toBe(1);
    await phone.keep.send();
    await other.keep.send();
    expect([await other.prayers(), await verses(other)]).toEqual([['ASR', 'FAJR'], [5]]);
  });

  test('another device that logs something gets no save in answer', async () => {
    const { server, phone, other } = await two();
    clock.now += 1_000;
    await place(phone, 6);
    clock.now += 1_000;
    await other.pray('ASR');
    await other.keep.send();
    const saves = server.seen.length;
    await phone.keep.send();
    expect(await phone.prayers()).toEqual(['ASR', 'FAJR']);
    expect([server.seen.length, phone.state.waiting, await verses(phone)]).toEqual([saves, 0, [6]]);
    // The next thing logged here brings it
    clock.now += 1_000;
    await phone.pray('ISHA');
    await phone.keep.send();
    await other.keep.send();
    expect([await other.prayers(), await verses(other)]).toEqual([['ASR', 'FAJR', 'ISHA'], [6]]);
  });

  test('the first run of a new day takes it along, which it makes whatever was done', async () => {
    const { phone, other } = await two();
    await place(phone, 7);
    jest.setSystemTime(NOW + 86_400_000);
    clock.now = NOW + 86_400_000;
    await phone.keep.send();
    await other.keep.send();
    expect(await verses(other)).toEqual([7]);
  });

  // Security review, 111
  test('both read on in the same place, on two days: whoever hears of the other last sends nothing back', async () => {
    const { server, phone, other } = await two();
    await place(phone, 1);
    await phone.pray('ZUHR');
    await phone.keep.send();
    await other.keep.send();
    const { id } = (await phone.ask('GET', '/quran/kept')).data.places[0] as { id: string };
    const go = (d: Device, verse: number, date: string) => d.ask('PUT', '/quran/place', { surah: 67, verse, date, id });
    clock.now += 1_000;
    await go(phone, 5, '2026-12-24');
    clock.now += 1_000;
    await go(other, 9, '2026-12-23');
    clock.now += 1_000;
    await other.pray('ASR');
    await other.keep.send();
    const saves = server.seen.length;
    await phone.keep.send();
    expect(await verses(phone)).toEqual([9]);
    expect([server.seen.length, phone.state.waiting]).toEqual([saves, 0]);
    // What settling changes beside it still goes: the same prayer logged on both
    clock.now += 1_000;
    await go(phone, 12, '2026-12-24');
    await other.pray('ISHA');
    await other.keep.send();
    clock.now += 1_000;
    await phone.pray('ISHA');
    await phone.keep.send();
    await other.keep.send();
    expect([await phone.prayers(), await other.prayers()]).toEqual([['ASR', 'FAJR', 'ISHA', 'ZUHR'], ['ASR', 'FAJR', 'ISHA', 'ZUHR']]);
    expect([await verses(phone), await verses(other), phone.state.waiting, other.state.waiting]).toEqual([[12], [12], 0, 0]);
  });

  test('signing out makes no save for it, and doesn’t speak of something unsent', async () => {
    const { server, phone } = await first();
    await place(phone, 8);
    const saves = server.seen.length;
    expect(await phone.keep.leave({ tryFirst: true })).toBe(true);
    expect([server.seen.length, phone.key]).toEqual([saves, null]);
  });
});

// Security review, 108
describe('whether there is something to lose', () => {
  const made: [string, (phone: Device) => Promise<unknown>][] = [
    ['a note on a verse', (p) => p.ask('PUT', '/quran/notes/2:255', { text: 'mine', date: '2026-12-23' })],
    ['a bookmark', (p) => p.ask('PUT', '/quran/marks/67:1', { on: true, date: '2026-12-23' })],
    ['a place in the Quran', (p) => p.ask('PUT', '/quran/place', { surah: 67, verse: 1, date: '2026-12-23' })],
    ['a list', (p) => p.ask('POST', '/own/lists', { name: 'My medicines', icon: 'list' })],
    ['a kind of dhikr', (p) => p.ask('POST', '/customization/dhikr-types', { name: 'mine' })],
    ['a prayer', (p) => p.pray('FAJR')],
  ];
  test.each(made)('%s is, and what signing up asks for isn’t', async (_what, make) => {
    const phone = new Device(new FakeAccount());
    await phone.keep.open(ACCOUNT);
    await phone.ask('POST', '/users/onboarding', JOIN);
    expect(phone.state.toLose).toBe(false);
    await make(phone);
    expect(phone.state.toLose).toBe(true);
  });
});

// Security review, 113
describe('signing out after the server ended the session', () => {
  test('forgets the key and the entries, which were only closed', async () => {
    const { phone } = await first();
    await phone.keep.close();
    expect(await phone.keep.leave({ tryFirst: false, who: ACCOUNT.id })).toBe(true);
    expect([phone.key, phone.shelves.size]).toEqual([null, 0]);
  });
  test('keeps them when something wasn’t sent, until they say that it may be lost', async () => {
    const { server, phone } = await first();
    server.offline = true;
    await phone.pray('ASR');
    await phone.keep.close();
    expect(await phone.keep.leave({ tryFirst: false, who: ACCOUNT.id })).toBe(false);
    expect([phone.key !== null, phone.shelves.size, phone.keep.stays(ACCOUNT.id)]).toEqual([true, 1, true]);
    expect(await phone.keep.leave({ tryFirst: false, who: ACCOUNT.id, losing: true })).toBe(true);
    expect([phone.key, phone.shelves.size]).toEqual([null, 0]);
  });
  test('and nothing goes of someone else, or of someone who came back meanwhile', async () => {
    const { phone } = await first();
    await phone.keep.close();
    await phone.keep.leave({ tryFirst: false, who: 'someone else' });
    await phone.keep.open(ACCOUNT);
    await phone.keep.send();
    expect(await phone.prayers()).toEqual(['FAJR']);
  });
});

/** 122: "stopped" was kept as a row that the next start left out, so the phone locked itself with what was logged since behind it. */
test('after a stop, a phone that started again stays open at every start, also without internet', async () => {
  const { server, phone } = await first();
  await phone.add('my old');
  await phone.keep.send();
  const second = await new Device(server).open();
  await second.keep.startAgain();
  await second.add('my new');
  await phone.keep.stop();
  for (const offline of [false, false, true, true, false]) {
    server.offline = offline;
    second.start();
    await second.open();
    await second.keep.come();
    expect(second.state).toMatchObject({ standing: 'open', apart: { due: null } });
    expect(await second.has()).toEqual(['new']);
  }
  await second.keep.unlock(phone.firstCode);
  await second.keep.send();
  expect(second.state).toMatchObject({ standing: 'open', apart: null, waiting: 0 });
  expect(await second.has()).toEqual(['new', 'old']);
});

test('with no room to write the day down, the phone says it all the same, and once more at the next start', async () => {
  const { server, phone } = await first();
  server.mostBeside = null;
  const second = await new Device(server).open();
  await second.keep.startAgain();
  const shelf = second.shelves.get(ACCOUNT.id)!;
  const { save } = shelf;
  shelf.save = async () => Promise.reject(new Error('full'));
  await phone.keep.stop();
  await second.keep.come();
  expect(second.state).toMatchObject({ standing: 'open', apart: { due: null }, failed: false });
  second.start();
  await second.open();
  await second.keep.come();
  expect(second.state).toMatchObject({ standing: 'open', apart: { due: null } });
  shelf.save = save;
  await second.add('my new');
  expect(await second.has()).toEqual(['new']);
});
