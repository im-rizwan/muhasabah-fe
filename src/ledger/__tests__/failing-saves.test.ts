import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import { clock, Device } from '@/ledger/__testutils__/device';
import { browser, tab } from '@/ledger/__testutils__/tab';
/** Saves that fail or are refused, on any device: nothing that was answered or received is lost, twice or empty. */
const START = clock.now;
beforeEach(() => { jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }); clock.now = START; });
afterEach(() => jest.useRealTimers());
type Shelfed = { ledger: { shelf: { save: (c: { name: string; json: string | null }[]) => Promise<void> }; rows(): Promise<{ name: string; json: string }[]> } };
const inside = (d: Device) => (d.keep as unknown as Shelfed).ledger;
async function setUp() {
  const server = new FakeAccount(); const phone = await new Device(server).open(); await phone.add('my one'); await phone.keep.send(); const parts = browser();
  const a = await tab(server, parts); await a.keep.unlock(phone.keep.recoveryCode()!); await a.keep.send(); const b = await tab(server, parts); await b.keep.send(); return { server, phone, parts, a, b };
}
/** The next `n` saves that hold a record fail as on a full disk. */
const failing = (d: Device, n = 1) => { const { shelf } = inside(d); const save = shelf.save; let left = n; shelf.save = async (c) => { if (left > 0 && c.some((x) => !x.name.startsWith('~'))) { left -= 1; throw new Error('QuotaExceededError'); } return save(c); }; };
it('B1 what came from the server while the disk was full is on this device after it is opened again', async () => {
  const { phone, a } = await setUp(); await phone.add('my two'); await phone.keep.send();
  failing(a); await a.keep.send().catch(() => undefined); await a.keep.send(); expect(await a.has()).toEqual(['one', 'two']); expect(a.state).toMatchObject({ failed: false, missing: 0 });
  await a.again(); expect(await a.has()).toEqual(['one', 'two']);
});
it('B2 and it is still on the other device after both changed the same day', async () => {
  const { phone, a } = await setUp(); await phone.pray('FAJR'); await phone.keep.send();
  failing(a); await a.keep.send().catch(() => undefined); await a.keep.send(); await a.again(); await a.pray('ISHA'); await a.keep.send(); await phone.keep.send(); await a.keep.send();
  expect(await phone.prayers()).toEqual(['FAJR', 'ISHA']); expect(await a.prayers()).toEqual(['FAJR', 'ISHA']);
});
it('B3 after a save that failed for want of room, the pages can still be read', async () => {
  const { a } = await setUp(); const { shelf } = inside(a); shelf.save = async () => { throw new Error('QuotaExceededError'); };
  await expect(a.add('my lost')).rejects.toThrow('Quota'); await expect(a.prayers()).resolves.toEqual([]);
});
it('B4 refused twice over, then asked again with the same key: once', async () => {
  const { a, b } = await setUp(); const { shelf } = inside(a); const save = shelf.save; let n = 0;
  const other = (b.keep as unknown as { ledger: { intentions: { set(id: string, v: object): void }; save(): Promise<void> } }).ledger;
  shelf.save = async (c) => { if (n < 2 && c.some((x) => x.name.startsWith('day/'))) { n += 1; other.intentions.set(`cfromb000${n}`, { id: `cfromb000${n}`, name: `my b${n}`, at: 1, changed: n }); await other.save(); } return save(c); };
  const ask = () => a.keep.ask({ method: 'POST', path: '/tracking/quran', body: { date: '2026-12-23', surahNumber: 2, versesCount: 3, quranActivityTypeId: 'RECITATION' }, key: 'k1' });
  await expect(ask()).rejects.toThrow('in between'); expect(n).toBe(2); await ask(); await ask(); for (const t of [a, b, a]) await t.keep.send();
  const rows = (await inside(b).rows()).filter((r) => r.name.startsWith('day/')); expect(JSON.parse(rows[0]!.json).quran).toHaveLength(1); expect(await a.has()).toEqual(['b1', 'b2', 'one']);
});
it('B6 as B1, and this device then saves something: another new device still gets what the phone had sent', async () => {
  const { phone, a, server } = await setUp(); const code = phone.keep.recoveryCode()!; await phone.add('my two'); await phone.keep.send();
  failing(a); await a.keep.send().catch(() => undefined); await a.keep.send(); await a.again(); await a.add('my three'); await a.keep.send();
  const c = await new Device(server).open(); await c.keep.unlock(code); await c.keep.send(); expect(await c.has()).toEqual(['one', 'three', 'two']);
});
it.each([1, 2, 3, 5, 8])('B5 saves of both tabs fail and are refused at random (%s): nothing answered is lost, twice or empty', async (seed) => {
  const { phone, a, b } = await setUp(); let s = seed * 7919; const roll = (n: number) => (s = (s * 48271) % 2147483647) % n; const kept: string[] = ['one']; let on = true;
  for (const d of [a, b]) { const { shelf } = inside(d); const save = shelf.save; shelf.save = async (c) => { if (on && roll(6) === 0) throw new Error('QuotaExceededError'); return save(c); }; }
  for (let i = 0; i < 40; i++) {
    const t = roll(2) ? a : b; const name = `n${i}`;
    if (roll(4) === 0) await phone.add(`my p${i}`).then(() => kept.push(`p${i}`)).then(() => phone.keep.send());
    else if (roll(3) === 0) await t.keep.send().catch(() => undefined);
    else { const ask = () => t.keep.ask({ method: 'POST', path: '/customization/intentions', body: { name: `my ${name}` }, key: name }); for (let k = 0; k < 6; k++) { try { const r = await ask(); if (r.status < 400) { kept.push(name); break; } } catch { /* the outbox asks again */ } if (k === 5) kept.push(`?${name}`); } }
  }
  on = false; for (let i = 0; i < 4; i++) for (const t of [a, b, phone]) await t.keep.send();
  const sure = kept.filter((k) => !k.startsWith('?')).sort(); const maybe = kept.filter((k) => k.startsWith('?')).map((k) => k.slice(1));
  for (const t of [a, b, phone]) { expect((await t.has()).filter((x) => !maybe.includes(x))).toEqual(sure); expect(t.state).toMatchObject({ failed: false, waiting: 0, missing: 0 }); }
  expect((await inside(a).rows()).filter((r) => !r.json || r.json === 'null')).toEqual([]);
  await a.again(); await b.again(); for (const t of [a, b]) expect((await t.has()).filter((x) => !maybe.includes(x))).toEqual(sure);
});
