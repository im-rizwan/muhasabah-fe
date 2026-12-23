import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { clock, DAY_MS, Device, today } from '../__testutils__/device';
import { browser, tab } from '../__testutils__/tab';

/** The app open in more than one tab of a browser: one set of rows and one key, and each tab with its own memory. */
const START = clock.now;
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  clock.now = START;
});
afterEach(() => jest.useRealTimers());

async function twoTabs({ days = 0, locks = true } = {}) {
  const server = new FakeAccount();
  const phone = await new Device(server).open();
  for (let day = 0; day < days; day++, clock.now += DAY_MS) {
    await phone.pray('FAJR', today());
    await phone.keep.send();
  }
  await phone.add('my one');
  await phone.keep.send();
  const parts = browser(locks);
  const a = await tab(server, parts);
  await a.keep.unlock(phone.keep.recoveryCode()!);
  await a.keep.send();
  const b = await tab(server, parts);
  await b.keep.send();
  return { server, phone, parts, a, b };
}

it.each([true, false])('57: a new key made in one tab: the other takes it from the browser, and nothing seems to be missing (locks: %s)', async (locks) => {
  const { server, a, b } = await twoTabs({ days: 12, locks });
  const fresh = await a.keep.another('code');
  await a.keep.agree(fresh);
  await b.add('my from-b');
  await b.keep.send();
  expect(b.state).toMatchObject({ standing: 'open', failed: false, waiting: 0, missing: 0 });
  await a.keep.send();
  expect(a.state).toMatchObject({ standing: 'open', failed: false, missing: 0 });
  expect(await a.has()).toEqual(['from-b', 'one']);
  // And it can make another
  const last = await a.keep.another('code');
  await a.keep.agree(last);
  expect(server.vault).toMatchObject({ keyNumber: 3 });
  await b.keep.send();
  expect(b.state).toMatchObject({ standing: 'open', missing: 0 });
  const next = await new Device(server).open();
  expect(await next.keep.unlock(last)).toMatchObject({ ok: true });
  await next.keep.send();
  expect(next.state.missing).toBe(0);
  expect(await next.has()).toEqual(['from-b', 'one']);
  expect(await next.prayers()).toHaveLength(12);
});

it('57: a tab whose key is older never puts that key back in the browser', async () => {
  const { a, b, parts, server } = await twoTabs();
  const code = await b.keep.another('code');
  await a.keep.agree(await a.keep.another('code'));
  await b.keep.stay();
  await expect(b.keep.agree(code)).rejects.toMatchObject({ code: 'NEXT_NOT_FOUND' });
  const c = await tab(server, parts);
  await c.keep.send();
  expect(c.state).toMatchObject({ standing: 'open', missing: 0 });
  expect(await c.has()).toEqual(['one']);
});

it('57: both make one at the same moment: one counts, and both tabs go on', async () => {
  const { a, b, server } = await twoTabs();
  const codes = [await a.keep.another('code'), await b.keep.another('code')];
  await Promise.allSettled([a.keep.agree(codes[0]!), b.keep.agree(codes[1]!)]);
  for (const t of [a, b, a]) await t.keep.send();
  for (const t of [a, b]) {
    expect(t.state).toMatchObject({ standing: 'open', missing: 0, failed: false });
    expect(await t.has()).toEqual(['one']);
  }
  const opens: boolean[] = [];
  for (const code of codes) opens.push((await (await new Device(server).open()).keep.unlock(code)).ok);
  expect(opens.filter(Boolean)).toHaveLength(1);
  // Whoever wrote down the other one is told
  expect([a, b].map((t) => t.state.unused)).toEqual(opens.map((o) => !o));
});

it('a tab that fell asleep while it was sending holds up nobody for long', async () => {
  const { server, a, b, phone } = await twoTabs();
  const { read } = server.api;
  const records = server.api.records;
  // The answer never comes: the browser put the tab to sleep
  const asleep = new Promise<void>((resolve) => (server.api.records = () => ({ ...records(''), read: () => (resolve(), new Promise(() => undefined)) })));
  await a.add('my a');
  void a.keep.send();
  await asleep;
  Object.assign(server.api, { records, read });
  await b.add('my b');
  const sent = b.keep.send();
  for (let n = 0; n < 50; n++) await new Promise((resolve) => setImmediate(resolve));
  expect(b.state.waiting).toBeGreaterThan(0);
  await jest.advanceTimersByTimeAsync(31_000);
  await sent;
  expect(b.state).toMatchObject({ waiting: 0, failed: false, missing: 0 });
  await phone.keep.send();
  expect(await phone.has()).toEqual(['a', 'b', 'one']);
  // The same turn isn't waited for twice: no time passes here
  await b.add('my c');
  await b.keep.send();
  expect(b.state).toMatchObject({ waiting: 0, failed: false });
});

it('two tabs that send at the same time, with a day that begins between them', async () => {
  const { a, b } = await twoTabs({ days: 3 });
  for (let day = 0; day < 6; day++) {
    clock.now += DAY_MS;
    await Promise.all([a.add(`my a${day}`), b.add(`my b${day}`)]);
    await Promise.all([a.keep.send(), b.keep.send()]);
  }
  for (const t of [a, b, a]) await t.keep.send();
  for (const t of [a, b]) {
    expect(t.state).toMatchObject({ missing: 0, waiting: 0, failed: false });
    expect(await t.has()).toHaveLength(13);
  }
});
