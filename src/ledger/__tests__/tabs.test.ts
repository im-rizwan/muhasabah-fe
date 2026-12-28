import { leavePage, page, showPage } from '@/vault/browser-db';
import { browserKeyStore } from '@/vault/browser-key-store';
import { madeFrom } from '@/vault/held';
import { webCipher } from '@/vault/webCipher';
import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { clock, DAY_MS, Device, today } from '../__testutils__/device';
import type { FakeIndexedDB } from '../__testutils__/fakeIndexedDB';
import { browser, tab } from '../__testutils__/tab';
import { openShelf } from '../locked-rows';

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
  await a.keep.unlock(phone.firstCode);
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

it('68: a page that is being left gives its turn to the next one, and begins nothing more', async () => {
  const { server, a, b } = await twoTabs();
  const records = server.api.records;
  let answer = () => undefined as void;
  // The page goes while its request is out, as in a reload
  const out = new Promise<void>((resolve) => (server.api.records = (token) => {
    const real = records(token);
    return { ...real, read: (...asked: Parameters<typeof real.read>) => (resolve(), new Promise((go) => (answer = () => go(real.read(...asked))))) };
  }));
  await a.add('my a');
  const leaving = a.keep.send();
  await out;
  Object.assign(server.api, { records });
  leavePage();
  const late = a.keep.send();
  let begun = false;
  void late.then(() => (begun = true));
  // The next page is another one: here it shares this module, so it is shown at once
  showPage();
  await b.add('my b');
  await b.keep.send();
  expect(b.state).toMatchObject({ waiting: 0, failed: false, missing: 0 });
  // Shown again by the Back button, it goes on where it was
  answer();
  await leaving;
  await late;
  expect(begun).toBe(true);
  await a.keep.send();
  expect(a.state).toMatchObject({ waiting: 0, failed: false, missing: 0 });
  expect(await a.has()).toEqual(['a', 'b', 'one']);
});

it('68: nothing begins on a page that was left', async () => {
  const shelf = await openShelf('u9', browser());
  const seen: string[] = [];
  leavePage();
  const waits = shelf.alone!(async () => void seen.push('work'));
  for (let n = 0; n < 20; n++) await new Promise((resolve) => setImmediate(resolve));
  expect(seen).toEqual([]);
  showPage();
  await waits;
  expect(seen).toEqual(['work']);
});

it('a page that is left in the middle of a transaction lets go of it, and does it again when it comes back', async () => {
  const parts = browser();
  const [one, two] = [await openShelf('u9', parts), await openShelf('u9', parts)];
  await one.all();
  const writers = () => [...(parts.indexedDB as unknown as FakeIndexedDB).databases.values()].flatMap((stores) => [...stores.values()].map((store) => store.writers.length));
  const before = new Set(page.letGo);
  const saving = one.save([{ name: 'day/1', json: '{"a":1}' }]);
  // The entry is locked first, which takes a while on a busy computer
  for (const until = jest.getRealSystemTime() + 4_000; jest.getRealSystemTime() < until && page.letGo.size === before.size; ) await new Promise((resolve) => setImmediate(resolve));
  expect(Math.max(...writers())).toBe(1);
  leavePage();
  // Safari would leave it open for good otherwise, and every later page would wait
  for (let n = 0; n < 20; n++) await new Promise((resolve) => setImmediate(resolve));
  expect(Math.max(...writers())).toBe(0);
  expect((parts.indexedDB as unknown as FakeIndexedDB).databases.get('muhasabah-u9')!.get('rows')!.rows.size).toBe(0);
  // The next page is another one: here it shares this module
  showPage();
  await saving;
  expect(await two.all()).toEqual([{ name: 'day/1', json: '{"a":1}' }]);
  expect(await one.stale!()).toBe(false);
  expect(page.letGo).toEqual(before);
});

it('68: a tab that died with the rows in its hands holds up nobody for long, and nothing is written over', async () => {
  const parts = browser();
  const [one, two, three] = [await openShelf('u9', parts), await openShelf('u9', parts), await openShelf('u9', parts)];
  for (const shelf of [one, two, three]) await shelf.all();
  let wake = () => undefined as void;
  const sleeping = one.alone!(async () => {
    await new Promise<void>((resolve) => (wake = resolve));
    await one.save([{ name: 'x', json: '"old"' }]);
  });
  const goOn = (shelf: typeof two, json: string) =>
    shelf.alone!(async () => {
      if (await shelf.stale!()) await shelf.all();
      await shelf.save([{ name: 'x', json }]);
    });
  // Two that go on take turns among themselves
  const both = Promise.all([goOn(two, '"two"'), goOn(three, '"three"')]);
  await jest.advanceTimersByTimeAsync(11_000);
  await both;
  const kept = (await two.all())[0]!.json;
  expect(['"two"', '"three"']).toContain(kept);
  wake();
  await expect(sleeping).rejects.toThrow('in between');
  expect(await two.all()).toEqual([{ name: 'x', json: kept }]);
});

/** 75. A tab whose save is refused, or fails, leaves nothing half done for the next save to write down. */
describe('75: a save that did not go through', () => {
  type Rows = { save: (changes: unknown[]) => Promise<void> };
  const shelfOf = (d: Device) => (d.keep as unknown as { ledger: { shelf: Rows } }).ledger.shelf;
  const rowsOf = async (d: Device) => (d.keep as unknown as { ledger: { rows(): Promise<{ name: string; json: string | null }[]> } }).ledger.rows();
  const settle = async (...tabs: Device[]) => {
    for (let i = 0; i < 3; i++) for (const t of tabs) await t.keep.send();
  };

  it('refused, because the other tab saved in between: it is asked once more by itself, and kept', async () => {
    const { phone, a, b } = await twoTabs();
    const shelf = shelfOf(a);
    const save = shelf.save;
    // Asleep in the middle of its save, and the other goes on without its turn
    shelf.save = async (changes) => {
      shelf.save = save;
      const { ledger } = b.keep as unknown as { ledger: { intentions: { set(id: string, v: object): void }; save(): Promise<void> } };
      ledger.intentions.set('cfromb0001', { id: 'cfromb0001', name: 'my from-b', at: 1, changed: 1 });
      await ledger.save();
      return save(changes);
    };
    await a.add('my from-a');
    await settle(a, b);
    for (const t of [a, b]) expect(t.state).toMatchObject({ failed: false, waiting: 0 });
    expect(await a.has()).toEqual(['from-a', 'from-b', 'one']);
    expect(await b.has()).toEqual(['from-a', 'from-b', 'one']);
    await phone.keep.send();
    expect(await phone.has()).toEqual(['from-a', 'from-b', 'one']);
  });

  it('failed, because the disk is full, and then the other tab saved: nothing empty is written, and both go on sending', async () => {
    const { a, b } = await twoTabs();
    const shelf = shelfOf(a);
    const save = shelf.save;
    shelf.save = async () => {
      throw new Error('QuotaExceededError');
    };
    await expect(a.add('my lost')).rejects.toThrow('Quota');
    shelf.save = save;
    await b.add('my from-b');
    await a.add('my later');
    await settle(a, b);
    for (const t of [a, b]) expect(t.state).toMatchObject({ failed: false, waiting: 0 });
    expect((await rowsOf(a)).filter((r) => !r.json || r.json === 'null')).toEqual([]);
    expect(await b.has()).toEqual(['from-b', 'later', 'one']);
  });

  it('a browser that already has such an empty row sends again, and signs out', async () => {
    const { server, parts, a, b } = await twoTabs();
    await b.add('my before');
    await shelfOf(b).save([{ name: 'intention/cghost0001', json: undefined }, { name: '~unsettled/intention/cghost0001', json: '1' }]);
    expect((await rowsOf(b)).some((r) => !r.json)).toBe(true);
    await b.add('my from-b');
    await settle(b, a);
    for (const t of [a, b]) expect(t.state).toMatchObject({ failed: false, waiting: 0 });
    await a.keep.close();
    await b.keep.close();
    const c = await tab(server, parts);
    await settle(c);
    expect(c.state).toMatchObject({ standing: 'open', failed: false, waiting: 0 });
    expect(await c.has()).toEqual(['before', 'from-b', 'one']);
    expect(await c.keep.leave({ tryFirst: true })).toBe(true);
  });
});

it('96: a key that a page was writing down when it was left is not written over a newer one', async () => {
  const parts = browser();
  const store = () => browserKeyStore('u9', parts as never);
  const cipher = webCipher();
  const held = async (keyNumber: number) => ({ vaultId: 'v', keyNumber, ...(await madeFrom(cipher, cipher.random(32))), recoveryWrap: `wrap ${keyNumber}` });
  const [older, newer] = [await held(2), await held(3)];
  const before = page.letGo.size;
  const cut = store().save(older as never).then(() => 'saved', () => 'failed');
  // A busy machine needs many more turns than a quiet one
  for (let n = 0; n < 50_000 && page.letGo.size === before; n++) await new Promise((resolve) => setImmediate(resolve));
  expect(page.letGo.size).toBe(before + 1);
  leavePage();
  // The next page is another one: here it shares this module
  showPage();
  await store().save(newer as never);
  expect(await cut).toBe('failed');
  expect(await store().load()).toMatchObject({ keyNumber: 3, recoveryWrap: 'wrap 3' });
}, 15_000);
