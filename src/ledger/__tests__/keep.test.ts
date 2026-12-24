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
  await second.keep.unlock(phone.keep.recoveryCode()!);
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

test('a browser that makes the first key keeps nothing before the code was typed back', async () => {
  const server = new FakeAccount();
  const browser = new Device(server, true);
  await browser.keep.open(ACCOUNT);
  const { standing, code } = browser.keep.state.getState();
  expect(standing).toBe('code');
  expect(server.vault).toBeNull();
  expect(browser.shelves.get('u1')?.rows.size).toBe(0);
  expect(await browser.keep.begin(code!.replace(/.$/, (last) => (last === 'Z' ? 'Y' : 'Z')))).toMatchObject({ ok: false });
  expect(await browser.keep.begin(code!)).toMatchObject({ ok: true });
  expect(browser.keep.state.getState()).toMatchObject({ standing: 'open', code: null, codeKept: true, hasKey: false });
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
  await second.keep.unlock(phone.keep.recoveryCode()!);
  await second.keep.send();
  expect(second.keep.person().isOnboarded).toBe(false);
});

test('without the key, starting again waits, and this phone works by itself until then', async () => {
  const { server, phone } = await first();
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
  await third.keep.unlock(second.keep.recoveryCode()!);
  await third.keep.send();
  expect(await third.prayers()).toEqual(['ISHA']);
});

test('they find their code after all: both histories are one', async () => {
  const { server, phone } = await first();
  const code = phone.keep.recoveryCode()!;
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

test('where someone is reading waits for the next thing they do: it is no save of its own', async () => {
  const { server, phone } = await first();
  const place = (verse: number) => phone.ask('PUT', '/quran/place', { surah: 67, verse, date: '2026-12-23' });
  const seen = server.seen.length;
  await place(1);
  expect(phone.keep.onlyPlace).toBe(true);
  await place(2);
  await jest.advanceTimersByTimeAsync(10_000);
  expect([server.seen.length, phone.state.waiting, phone.keep.onlyPlace]).toEqual([seen, 1, true]);
  // The next thing takes it along
  await phone.pray('ASR');
  expect(phone.keep.onlyPlace).toBe(false);
  await place(3);
  expect(phone.keep.onlyPlace).toBe(false);
  await jest.advanceTimersByTimeAsync(5_000);
  await phone.keep.send();
  expect(phone.state.waiting).toBe(0);
  expect(server.seen.length).toBeGreaterThan(seen);
  // And so does leaving the app, which sends whatever waits
  await place(4);
  await phone.keep.send();
  expect([phone.state.waiting, phone.keep.onlyPlace]).toEqual([0, false]);
  // An iPhone says "inactive" and then "background" as someone leaves, and "active" as they come back: one save in all
  await place(5);
  const saved = server.seen.length;
  await Promise.all([phone.keep.send(), phone.keep.send()]);
  await phone.keep.send();
  expect(server.seen.length).toBe(saved + 1);
});
