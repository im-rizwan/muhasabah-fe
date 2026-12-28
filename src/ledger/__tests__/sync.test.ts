import { webcrypto } from 'node:crypto';
import { idForServer, idKey, recordId, recordKey } from '@/vault/format';
import { webCipher } from '@/vault/webCipher';
import { FakeVault } from '../__testutils__/vaultServer';
import { Ledger, MemoryShelf } from '../ledger';
import { merged, plainText } from '../merge';
import type { DayRecord } from '../record';
import { localServer } from '../server';
import { boxesOf, madeIt, makeReady, NewerKey, OlderKey, OtherVault, sync, waiting, type VaultKeys, type VaultServer } from '../sync';
import { WORLD } from '../world';

const cipher = webCipher(webcrypto as unknown as Crypto);
const VAULT = '7d444840-9dc0-11d1-b245-5ffdce74fad2';
const accountKey = (n: number) => new Uint8Array(32).fill(n);
const pairFor = async (keyNumber: number) => ({ records: await cipher.key(recordKey(accountKey(keyNumber))), ids: await cipher.macKey(idKey(accountKey(keyNumber))) });
const keysFor = async (vaultId = VAULT, keyNumber = 1): Promise<VaultKeys> => ({ cipher: cipher as VaultKeys['cipher'], vaultId, keyNumber, ...(await pairFor(keyNumber)) });

const DAY = 86_400_000;
const START = Date.parse('2026-12-20T08:00:00.000Z');
let clock = START;
beforeEach(() => {
  clock = START;
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
});
afterEach(() => jest.restoreAllMocks());

class Dropped extends Error {}

/** One of a person's devices: its own storage, and a clock that may be wrong. */
class Device {
  ledger!: Ledger;
  private ask!: ReturnType<typeof localServer>;
  constructor(readonly name: string, public keys: VaultKeys, readonly server: VaultServer, readonly skew = 0, readonly shelf = new MemoryShelf()) {}
  now = () => clock + this.skew;
  async open() {
    this.ledger = await Ledger.open(this.shelf);
    this.ask = localServer({ ledger: this.ledger, userId: 'u', account: () => ({}), world: WORLD, now: this.now });
    return this;
  }
  async do(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, key?: string): Promise<any> {
    clock += 1000;
    const answer = await this.ask({ method, path, body, ...(key ? { key } : null) });
    if (answer.status >= 400) throw new Error(`${method} ${path}: ${JSON.stringify(answer.body)}`);
    return (answer.body as { data?: unknown } | null)?.data;
  }
  sync = (server = this.server) => sync(this.ledger, this.keys, server, () => new Date(this.now()).toISOString().slice(0, 10));
  state = () => Object.fromEntries(this.ledger.names().sort().map((n) => [n, plainText(this.ledger.record(n))]));
  waiting = () => waiting(this.ledger);
}
async function pair(skew = 0) {
  const vault = new FakeVault(VAULT);
  const keys = await keysFor();
  return { vault, keys, phone: await new Device('phone', keys, vault.server).open(), web: await new Device('web', keys, vault.server, skew).open() };
}
const dhikr = (count: number, date = '2026-12-20') => ({ dhikrTypeId: 'dhikr.subhanallah', count, date });
/** This device makes the next key and puts everything in place under it, as `Keep` does. */
async function newKey(device: Device, vault: FakeVault): Promise<void> {
  const keys = await keysFor(VAULT, device.keys.keyNumber + 1);
  await device.sync();
  const boxes = new Map<string, string>();
  const ready = await makeReady(device.ledger, keys, 'next', async (changes) => changes.forEach(({ id, box }) => boxes.set(id, box)), new Date(device.now()).toISOString().slice(0, 10));
  expect(boxes.size).toBe(ready.records);
  vault.replaceAll(boxes, keys.keyNumber, ready.now);
  await madeIt(device.ledger, VAULT, keys.keyNumber);
  device.keys = keys;
}
const both = async (...devices: Device[]) => {
  for (let i = 0; i < 2; i++) for (const d of devices) await d.sync();
};
const counts = (d: Device, day = '2026-12-20') => (d.ledger.days.get(day)?.dhikr ?? []).map((e) => e.count).sort();

it('brings what one device logged to the other, and sends nothing twice', async () => {
  const { phone, web, vault } = await pair();
  await phone.do('POST', '/tracking/dhikr', dhikr(33));
  await phone.do('POST', '/customization/dhikr-types', { name: 'My own' });
  expect(await phone.sync()).toMatchObject({ sent: 1 });
  expect(phone.waiting()).toEqual([]);
  expect(await web.sync()).toMatchObject({ received: 2, sent: 0 });
  expect(web.state()).toEqual(phone.state());
  expect(await phone.sync()).toMatchObject({ sent: 0, received: 0 });
  expect(vault.seen).toHaveLength(1);
});

it('adds up what both logged without internet', async () => {
  const { phone, web } = await pair();
  await phone.do('POST', '/tracking/dhikr', dhikr(33));
  await web.do('POST', '/tracking/dhikr', dhikr(34));
  await both(phone, web);
  expect(counts(phone)).toEqual([33, 34]);
  expect(web.state()).toEqual(phone.state());
});

it('keeps one Fajr, one night and one set of five prayers when both devices logged them', async () => {
  const { phone, web } = await pair();
  for (const [device, status, hour] of [[phone, 'PRAYED_ON_TIME', '22'], [web, 'PRAYED_LATE', '23']] as const) {
    const id = device === phone ? status : status;
    await device.do('POST', '/tracking/prayers/daily', { prayerName: 'FAJR', prayerStatusId: id, date: '2026-12-20' });
    await device.do('POST', '/tracking/sleep', { bedtime: `2026-12-19T${hour}:00:00.000Z`, wakeupTime: '2026-12-20T05:00:00.000Z', date: '2026-12-20' });
    await device.do('POST', '/routine/items', { kind: 'PRAYERS', name: 'The five prayers', unit: 'PRAYERS', target: 5, prayers: ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'], startDate: '2026-12-20' });
  }
  await both(phone, web);
  expect(web.state()).toEqual(phone.state());
  const day = phone.ledger.days.get('2026-12-20')!;
  expect(day.prayers).toMatchObject([{ status: 'PRAYED_LATE' }]);
  expect(day.sleep).toHaveLength(1);
  expect(phone.ledger.habits.values().filter((h) => h.archived === undefined)).toHaveLength(1);
});

it('keeps the name of something deleted on one device while the other was using it', async () => {
  const { phone, web } = await pair();
  const { id } = await phone.do('POST', '/customization/dhikr-types', { name: 'My own' });
  await both(phone, web);
  await phone.do('DELETE', `/customization/dhikr-types/${id}`);
  await web.do('POST', '/tracking/dhikr', { ...dhikr(10), dhikrTypeId: id });
  await both(phone, web);
  expect(web.state()).toEqual(phone.state());
  const [log] = (await phone.do('GET', '/tracking/dhikr')).items;
  expect(log.dhikrType).toMatchObject({ name: 'My own', archivedAt: expect.any(String) });
});

it('does not let a clock that is a year ahead win for good', async () => {
  const { phone, web } = await pair(365 * 86_400_000);
  const { id } = await phone.do('POST', '/tracking/dhikr', dhikr(33));
  await both(phone, web);
  await web.do('PUT', `/tracking/dhikr/${id}`, { count: 40 });
  await both(web, phone);
  expect(counts(phone)).toEqual([40]);
  clock += 10 * 60_000;
  await phone.do('PUT', `/tracking/dhikr/${id}`, { count: 99 });
  await both(phone, web);
  expect([counts(phone), counts(web)]).toEqual([[99], [99]]);
});

it('sends back what a restored server has lost, and nothing is lost on the way', async () => {
  const { phone, web, vault } = await pair();
  await phone.do('POST', '/tracking/dhikr', dhikr(1));
  await both(phone, web);
  const yesterday = vault.copy();
  await phone.do('POST', '/tracking/dhikr', dhikr(2));
  await phone.do('POST', '/tracking/dhikr', dhikr(3, '2026-12-19'));
  await both(phone, web);
  vault.restore(yesterday);
  await web.do('POST', '/tracking/dhikr', dhikr(4));
  await both(web, phone);
  expect(web.state()).toEqual(phone.state());
  expect(counts(phone)).toEqual([1, 2, 4]);
  // A new phone, with only what the server has
  const fresh = await new Device('new', phone.keys, vault.server).open();
  await fresh.sync();
  expect(fresh.state()).toEqual(phone.state());
});

it('takes nothing in from another vault, and sends nothing to it', async () => {
  const { phone } = await pair();
  await phone.do('POST', '/tracking/dhikr', dhikr(1));
  const other = new FakeVault('00000000-0000-4000-8000-000000000000');
  await expect(phone.sync(other.server)).rejects.toThrow(OtherVault);
  expect(other.seen).toEqual([]);
  expect(phone.waiting()).toHaveLength(1);
});

it('keeps going when the server is full, and says so', async () => {
  const { phone, vault } = await pair();
  vault.room = 0;
  await phone.do('POST', '/tracking/dhikr', dhikr(1));
  await phone.sync();
  clock += DAY;
  await phone.do('POST', '/tracking/dhikr', dhikr(2, '2026-12-21'));
  // The records don't fit any more, but today's box still takes everything
  expect(await phone.sync()).toMatchObject({ full: true });
  expect(phone.waiting()).toEqual([]);
  vault.room = Infinity;
  expect(await phone.sync()).toMatchObject({ full: false });
  expect(vault.size).toBeGreaterThan(0);
});

it('goes on in a second box on a day that outgrows the first', async () => {
  const { phone, web, vault } = await pair();
  for (let i = 1; i <= 160; i++) await phone.do('POST', '/tracking/dhikr', { ...dhikr(i), notes: 'a'.repeat(500) });
  await phone.do('POST', '/tracking/quran', { surahNumber: 2, quranActivityTypeId: 'RECITATION', versesCount: 5, date: '2026-12-20' });
  await both(phone, web);
  // Two for the day, and the one that is always there
  expect(vault.size).toBe(3);
  expect(web.state()).toEqual(phone.state());
  await web.do('DELETE', `/tracking/dhikr/${web.ledger.days.get('2026-12-20')!.dhikr![3]!.id}`);
  await both(web, phone);
  expect(phone.state()).toEqual(web.state());
  expect(phone.ledger.days.get('2026-12-20')!.dhikr).toHaveLength(159);
  const record = phone.ledger.days.get('2026-12-20')!;
  const boxes = boxesOf('day/2026-12-20', record).map(([, contents]) => contents as DayRecord);
  expect(plainText(boxes.reduce((a, b) => merged(b, a)))).toBe(plainText(record));
});

it('never shows the server anything it can read', async () => {
  const { phone, vault } = await pair();
  await phone.do('POST', '/customization/dhikr-types', { name: 'Very private words' });
  await phone.do('POST', '/tracking/dhikr', { ...dhikr(33), notes: 'nobody may read this' });
  await phone.sync();
  clock += DAY;
  await phone.sync();
  // A box as its bytes: in base64, letters and a `/` make a short word by chance now and then
  const sent = vault.seen.flatMap((body) => [JSON.parse(body)].flat() as { box: string }[]);
  const boxes = [...sent, ...vault.rows.values(), vault.now!].map((r) => Buffer.from(r.box, 'base64').toString('latin1'));
  const around = JSON.stringify(sent.map(({ box: _box, ...rest }) => rest));
  expect(sent.length).toBeGreaterThan(3);
  for (const words of ['private', 'nobody', 'dhikr', 'subhanallah', '2026-12-20', 'day/', 'list/', 'now/']) {
    expect(around).not.toContain(words);
    expect(boxes.filter((box) => box.includes(words))).toEqual([]);
  }
  const keys = sent.map((one) => Object.keys(one).sort().join());
  expect(new Set(keys)).toEqual(new Set(['base,box,keyNumber', 'base,box,id,keyNumber']));
});

describe('a server that lies, or was restored', () => {
  it('gets nothing locked with an old key once this device has a newer one', async () => {
    const { phone, vault, keys } = await pair();
    await phone.do('POST', '/tracking/dhikr', dhikr(1));
    await phone.sync();
    const old = vault.copy();
    await newKey(phone, vault);
    await phone.sync();
    const newer = vault.copy();
    vault.restore(old);
    await phone.do('POST', '/tracking/dhikr', dhikr(2));
    const before = vault.seen.length;
    await expect(phone.sync()).rejects.toThrow(OlderKey);
    expect(vault.seen).toHaveLength(before);
    expect(phone.waiting()).toHaveLength(1);
    // And one that still has the old key is told to get the new one
    vault.restore(newer);
    await expect(new Device('old', keys, vault.server).open().then((d) => d.sync())).rejects.toThrow(NewerKey);
  });

  it('changes the key with nothing lost, and takes in nothing locked with the old one afterwards', async () => {
    const { phone, web, vault } = await pair();
    for (let i = 0; i < 12; i++) await phone.do('POST', '/tracking/dhikr', dhikr(i + 1, `2026-12-${8 + i}`.replace('-8', '-08').replace('-9', '-09')));
    await both(phone, web);
    clock += DAY;
    await both(phone, web);
    const old = [...vault.rows.values()];
    await newKey(phone, vault);
    // Something the other device had not sent when the key changed
    await web.do('POST', '/tracking/dhikr', dhikr(77));
    expect([...vault.rows.values()].every((r) => r.keyNumber === 2)).toBe(true);
    expect(vault.size).toBeGreaterThanOrEqual(old.length);
    web.keys = phone.keys;
    await both(web, phone);
    expect(web.state()).toEqual(phone.state());
    const fresh = await new Device('new', phone.keys, vault.server).open();
    expect(await fresh.sync()).toMatchObject({ broken: 0, retired: 0, missing: 0 });
    expect(fresh.state()).toEqual(phone.state());
    expect(counts(fresh)).toContain(77);
    // Whoever has the old key can still make records with it
    for (const row of old) vault.rows.set(row.id, { ...row, revision: 5000 });
    (vault as unknown as { revision: number }).revision = 5000;
    const state = phone.state();
    expect(await phone.sync()).toMatchObject({ retired: old.length, received: 0 });
    expect(phone.state()).toEqual(state);
  });

  it('counts on from the highest number it ever saw, also after a restore, so that nothing seems to be missing', async () => {
    const { phone, web, vault } = await pair();
    const early = vault.copy();
    for (let day = 0; day < 6; day++, clock += DAY) {
      await phone.do('POST', '/tracking/dhikr', dhikr(day + 1, new Date(clock).toISOString().slice(0, 10)));
      await both(phone, web);
    }
    vault.restore(early);
    await both(web, phone);
    const fresh = await new Device('new', phone.keys, vault.server).open();
    expect(await fresh.sync()).toMatchObject({ missing: 0, older: 0 });
    for (const d of [phone, web]) expect(await d.sync()).toMatchObject({ missing: 0 });
    expect(fresh.state()).toEqual(phone.state());
  });

  it('a wrong clock names a line that is not there yet: the days go up all the same', async () => {
    const { phone, vault } = await pair();
    clock += 400 * DAY;
    await phone.sync();
    clock += 40 * DAY;
    await phone.do('POST', '/tracking/dhikr', dhikr(5, new Date(clock - DAY).toISOString().slice(0, 10)));
    const { save } = vault.server;
    // Ignored, as the page says, and never an error
    vault.server.save = (changes) => save(changes);
    expect(await phone.sync()).toMatchObject({ full: false });
    expect(phone.waiting()).toEqual([]);
  });

  it('swaps in the box it had refused, with the same counter: joined, and noticed', async () => {
    const { phone, web, vault } = await pair();
    await phone.do('POST', '/tracking/dhikr', dhikr(1));
    await both(phone, web);
    clock += DAY;
    await both(phone, web);
    const before = vault.copy();
    await phone.do('POST', '/tracking/dhikr', dhikr(2));
    clock += DAY;
    await phone.sync();
    const refused = new FakeVault(VAULT);
    Object.assign(refused, { rows: before.rows, now: before.now, revision: before.revision, generation: vault.generation });
    await web.do('POST', '/tracking/dhikr', dhikr(3));
    await web.sync(refused.server);
    // What the web locked from the same version, under a revision the phone hasn't seen
    vault.rows = new Map([...refused.rows].map(([id, row]) => [id, { ...row, revision: 5000 }]));
    (vault as unknown as { revision: number }).revision = 5000;
    const result = await phone.sync();
    expect(result.older).toBeGreaterThan(0);
    expect(counts(phone)).toEqual([1, 2, 3]);
  });

  it('holds back a record, or the second part of a long day: a new device notices', async () => {
    const { phone, vault } = await pair();
    for (let i = 1; i <= 160; i++) await phone.do('POST', '/tracking/dhikr', { ...dhikr(i), notes: 'a'.repeat(500) });
    await phone.sync();
    clock += DAY;
    await phone.sync();
    const all = vault.copy();
    expect(await (await new Device('new', phone.keys, vault.server).open()).sync()).toMatchObject({ missing: 0 });
    for (const id of all.rows.keys()) {
      vault.rows = new Map(all.rows);
      vault.rows.delete(id);
      const fresh = await new Device('new', phone.keys, { ...vault.server, save: async () => Promise.reject(new Dropped()), saveNow: async () => Promise.reject(new Dropped()) }).open();
      const result: { missing?: number } = {};
      await sync(fresh.ledger, fresh.keys, { ...vault.server, saveNow: async () => ({ status: 'saved', tag: 'x', generation: vault.generation }) }, () => '2026-12-21').then((r) => Object.assign(result, r));
      expect(result.missing).toBe(1);
    }
  });

  it('hides the box with today’s changes from a new device: it notices', async () => {
    const { phone, vault } = await pair();
    await phone.do('POST', '/tracking/dhikr', dhikr(1));
    await phone.sync();
    clock += DAY;
    await phone.do('POST', '/tracking/dhikr', dhikr(2));
    await phone.sync();
    const fresh = await new Device('new', phone.keys, { ...vault.server, read: async (after, tag) => ({ ...(await vault.server.read(after, tag)), now: null }) }).open();
    expect(await sync(fresh.ledger, fresh.keys, { ...fresh.server, saveNow: async () => ({ status: 'saved', tag: 'x', generation: vault.generation }) }, () => '2026-12-21')).toMatchObject({ missing: 1 });
  });

  it('gives that box out as a record: it is not taken in', async () => {
    const { phone, web, vault } = await pair();
    await phone.do('POST', '/tracking/dhikr', dhikr(1));
    await both(phone, web);
    const id = idForServer(await recordId(phone.keys.cipher, phone.keys.ids, 'now/me'));
    vault.rows.set(id, { id, revision: 5000, keyNumber: 1, box: vault.now!.box });
    (vault as unknown as { revision: number }).revision = 5000;
    expect(await web.sync()).toMatchObject({ broken: 1 });
    expect([...web.ledger.aside.keys()].filter((name) => name.includes('now/me'))).toEqual([]);
  });

  it('gives a box that does not open: it is written over with what is here', async () => {
    const { phone, web, vault } = await pair();
    await phone.do('POST', '/tracking/dhikr', dhikr(1));
    await both(phone, web);
    clock += DAY;
    await both(phone, web);
    for (const [id, row] of vault.rows) vault.rows.set(id, { ...row, revision: 5000, box: row.box.replace(/^(.{40})./, '$1_').replace('_', row.box[40] === 'A' ? 'B' : 'A') });
    (vault as unknown as { revision: number }).revision = 5000;
    expect((await phone.sync()).broken).toBeGreaterThan(0);
    clock += DAY;
    await both(phone, web);
    const fresh = await new Device('new', phone.keys, vault.server).open();
    expect(await fresh.sync()).toMatchObject({ broken: 0 });
    expect(fresh.state()).toEqual(phone.state());
  });
});

/** The network drops a request before or after the server got it. */
const shaky = (server: VaultServer, r: () => number): VaultServer => {
  const maybe = async <T>(work: () => Promise<T>): Promise<T> => {
    if (r() < 0.12) throw new Dropped('before');
    const answer = await work();
    if (r() < 0.12) throw new Dropped('after');
    return answer;
  };
  return { read: (after, tag) => maybe(() => server.read(after, tag)), save: (changes) => maybe(() => server.save(changes)), saveNow: (now) => maybe(() => server.saveNow(now)), olderNows: () => maybe(() => server.olderNows()) };
};
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

it.each(Array.from({ length: Number(process.env.WEEKS ?? 60) }, (_, i) => i + 1))('loses nothing over a hard week, run %i', async (seed) => {
  const r = rng(seed * 104_729);
  const int = (n: number) => Math.floor(r() * n);
  const pick = <T,>(xs: readonly T[]) => xs[int(xs.length)]!;
  const vault = new FakeVault(VAULT);
  let keys = await keysFor();
  let devices = await Promise.all([0, 40_000, -90_000].map((skew, i) => new Device(`d${i}`, keys, vault.server, skew).open()));
  const made = new Map<string, number>();
  const removed = new Set<string>();
  const items: string[] = ['dhikr.subhanallah'];
  let backup = vault.copy();
  const days = ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-14', '2026-12-01'];

  for (let step = 0; step < 120; step++) {
    const i = int(devices.length);
    const d = devices[i]!;
    const mine = d.ledger.entries('dhikr');
    const known = items.filter((id) => id.includes('.') || d.ledger.own('dhikr-types').some((x) => x.id === id && x.archived === undefined));
    if (r() < 0.06) clock += pick([2, 9, 26, 70]) * 3_600_000;
    switch (int(12)) {
      case 0: case 1: case 2: {
        const count = 1 + int(500);
        const log = await d.do('POST', '/tracking/dhikr', { ...dhikr(count, pick(days)), dhikrTypeId: pick(known) }, r() < 0.5 ? `k${step}` : undefined);
        made.set(log.id, count);
        break;
      }
      case 3: {
        if (!mine.length) break;
        const { entry } = pick(mine);
        await d.do('PUT', `/tracking/dhikr/${entry.id}`, r() < 0.4 ? { date: pick(days) } : { count: 1 + int(500) });
        break;
      }
      case 4: {
        if (!mine.length) break;
        const { entry } = pick(mine);
        await d.do('DELETE', `/tracking/dhikr/${entry.id}`);
        removed.add(entry.id);
        break;
      }
      case 5:
        await d.do('POST', '/tracking/prayers/daily', { prayerName: pick(['FAJR', 'ASR']), prayerStatusId: 'PRAYED_ON_TIME', date: pick(days) }).catch(() => undefined);
        break;
      case 6:
        if (items.length < 6) items.push((await d.do('POST', '/customization/dhikr-types', { name: `Item ${step}` })).id);
        break;
      case 7:
        await d.do('DELETE', `/customization/dhikr-types/${pick(items)}`).catch(() => undefined);
        break;
      case 8:
        // The app is closed halfway and opened again
        devices = await Promise.all(devices.map((x, n) => (n === i ? new Device(x.name, keys, vault.server, x.skew, x.shelf).open() : x)));
        break;
      case 9:
        // The vault itself is always the newest, so the records can be under an older key than it is
        if (r() < 0.25) {
          const { keyNumber } = vault;
          vault.restore(backup);
          vault.keyNumber = keyNumber;
        }
        else if (r() < 0.3) backup = vault.copy();
        break;
      case 10:
        // A new key now and then, from a device that has everything. The others hear of it at their next exchange
        if (r() < 0.15 && d.keys.keyNumber === vault.keyNumber && !(await d.sync()).missing) {
          await newKey(d, vault);
          keys = d.keys;
        }
        break;
      default:
        await d.sync(shaky(vault.server, r)).catch(async (error: unknown) => {
          if (error instanceof NewerKey) d.keys = { ...keys, before: { [d.keys.keyNumber]: d.keys, [keys.keyNumber - 1]: await pairFor(keys.keyNumber - 1) } };
          else if (!(error instanceof Dropped)) throw error;
        });
    }
  }
  for (const d of devices) if (d.keys.keyNumber < keys.keyNumber) d.keys = { ...keys, before: { [d.keys.keyNumber]: d.keys, [keys.keyNumber - 1]: await pairFor(keys.keyNumber - 1) } };
  await both(...devices);
  await both(...devices);
  const [first, ...others] = devices;
  for (const other of others) expect(other.state()).toEqual(first!.state());
  expect(devices.flatMap((d) => d.waiting())).toEqual([]);
  const left = new Set(first!.ledger.entries('dhikr').map((e) => e.entry.id));
  for (const id of made.keys()) if (!removed.has(id) && !left.has(id)) throw new Error(`Lost ${id}`);
  // Every entry is there once, and what it names has a name
  expect(left.size).toBe(first!.ledger.entries('dhikr').length);
  for (const { dhikrType } of (await first!.do('GET', '/tracking/dhikr')).items) expect(dhikrType?.name).toBeTruthy();
  const fresh = await new Device('new', keys, vault.server).open();
  expect(await fresh.sync()).toMatchObject({ missing: 0, damaged: 0 });
  for (const d of devices) expect(await d.sync()).toMatchObject({ missing: 0, damaged: 0 });
  expect(fresh.state()).toEqual(first!.state());
});
