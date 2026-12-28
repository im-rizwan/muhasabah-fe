import { webcrypto } from 'node:crypto';
import { browserKeyStore } from '@/vault/browser-key-store';
import { idKey, recordKey } from '@/vault/format';
import { webCipher } from '@/vault/webCipher';
import { FakeIndexedDB, FakeLocks } from '../__testutils__/fakeIndexedDB';
import { Ledger } from '../ledger';
import { waiting } from '../sync';
import { openShelf, removeShelf, type Browser } from '../locked-rows';

const crypto = webcrypto as unknown as Crypto;
const browser = () => {
  const indexedDB = new FakeIndexedDB();
  return { files: indexedDB, parts: { indexedDB, crypto, locks: new FakeLocks() } as unknown as Browser };
};
const intention = (name: string) => ({ id: name, name, at: 1, changed: 1 });

it('keeps records between two openings, with nothing readable in the files, names included', async () => {
  const { files, parts } = browser();
  const shelf = await openShelf('u1', parts);
  const ledger = await Ledger.open(shelf);
  ledger.intentions.set('patience', intention('Be patient at home'));
  ledger.days.set('2026-12-23', { dhikr: [{ id: 'd', at: 1, changed: 1, type: 'dhikr.istighfar', count: 100 }] } as never);
  await ledger.save();
  await shelf.close();
  expect(files.dump()).not.toMatch(/patien|home|2026-12|istighfar|intention|dhikr|day\//i);
  expect(files.dump()).toMatch(/"extractable":false/);
  expect(files.dump()).not.toMatch(/"extractable":true/);
  const again = await Ledger.open(await openShelf('u1', parts));
  expect(again.intentions.get('patience')?.name).toBe('Be patient at home');
  expect(again.days.get('2026-12-23')?.dhikr).toHaveLength(1);
});

it('lets two tabs change the same day without losing either', async () => {
  const { parts } = browser();
  const [one, two] = await Promise.all([openShelf('u1', parts), openShelf('u1', parts)]);
  const [a, b] = [await Ledger.open(one), await Ledger.open(two)];
  const log = (ledger: Ledger, id: string) =>
    ledger.turn(async () => {
      const day = ledger.days.get('2026-12-23') ?? {};
      ledger.days.set('2026-12-23', { ...day, dhikr: [...(day.dhikr ?? []), { id, at: 1, changed: 1, type: 't', count: 1 }] } as never);
      await ledger.save();
    });
  await Promise.all([log(a, '1'), log(b, '2'), log(a, '3'), log(b, '4')]);
  const seen = await Ledger.open(await openShelf('u1', parts));
  expect(seen.days.get('2026-12-23')?.dhikr?.map((d) => d.id).sort()).toEqual(['1', '2', '3', '4']);
});

it('knows what another tab logged and could not send, before one signs out', async () => {
  const { parts } = browser();
  const [a, b] = [await Ledger.open(await openShelf('u1', parts)), await Ledger.open(await openShelf('u1', parts))];
  await a.turn(async () => {
    a.intentions.set('a', intention('a'));
    await a.save();
  });
  // Memory says nothing of it yet. `Keep.leave` asks like this
  expect(waiting(b)).toEqual([]);
  expect(await b.turn(async () => waiting(b))).toEqual(['intention/a']);
});

it('keeps all of a change or none of it, and tries again', async () => {
  const { files, parts } = browser();
  const ledger = await Ledger.open(await openShelf('u1', parts));
  ledger.intentions.set('a', intention('a'));
  files.failNext = true;
  await expect(ledger.save()).rejects.toThrow('QuotaExceeded');
  expect((await Ledger.open(await openShelf('u1', parts))).intentions.get('a')).toBeUndefined();
  // What is held is read again first, so nothing that wasn't kept stays in sight; whoever was refused asks again
  await ledger.turn(async () => {
    expect(ledger.intentions.get('a')).toBeUndefined();
    ledger.intentions.set('a', intention('a'));
    await ledger.save();
  });
  expect((await Ledger.open(await openShelf('u1', parts))).intentions.get('a')?.name).toBe('a');
});

it('takes one account away, also while another tab has it open, and leaves the other', async () => {
  const { files, parts } = browser();
  const mine = await Ledger.open(await openShelf('u1', parts));
  mine.intentions.set('a', intention('a'));
  await mine.save();
  const other = await Ledger.open(await openShelf('u2', parts));
  other.intentions.set('b', intention('b'));
  await other.save();
  await removeShelf('u1', parts);
  expect([...files.databases.keys()]).toEqual(['muhasabah-u2']);
});

describe('the key in a browser', () => {
  const cipher = webCipher(crypto);
  const pair = async (n: number) => {
    const account = new Uint8Array(32).fill(n);
    return { records: (await cipher.key(recordKey(account))) as CryptoKey, ids: (await cipher.macKey(idKey(account))) as CryptoKey };
  };
  const held = async () => ({ vaultId: '7d444840-9dc0-11d1-b245-5ffdce74fad2', keyNumber: 2, ...(await pair(2)), before: { 1: await pair(1) }, earlier: { 1: 'QUxURVI=' }, token: 'VE9LRU4=', recoveryWrap: 'V1JBUA==', codeKept: 5 });

  it('comes back after the page was closed, and shows nothing in the files', async () => {
    const { files, parts } = browser();
    const kept = await held();
    await browserKeyStore('u1', parts).save(kept);
    expect(files.dump()).not.toMatch(/7d444840|VE9LRU4|V1JBUA|QUxURVI/);
    expect(files.dump()).not.toMatch(/"extractable":true/);
    expect(await browserKeyStore('u1', parts).load()).toEqual(kept);
    const store = browserKeyStore('u1', parts);
    await store.clear();
    expect(await store.load()).toBeNull();
    expect(files.dump()).not.toContain('AES-GCM');
  });

  it('remembers the key that is getting ready, and the one from before', async () => {
    const { files, parts } = browser();
    const { before: _none, ...plain } = await held();
    const kept = { ...(await held()), next: { id: 'NEXTID', unused: true as const, held: { ...plain, keyNumber: 3, ...(await pair(3)) } }, old: { ...plain, keyNumber: 1, ...(await pair(1)) } };
    await browserKeyStore('u1', parts).save(kept);
    expect(await browserKeyStore('u1', parts).load()).toEqual(kept);
    expect(files.dump()).not.toMatch(/NEXTID|"extractable":true/);
  });

  it('writes nothing for a computer that others use, and never takes an account key', async () => {
    const { files, parts } = browser();
    const store = browserKeyStore('u1', parts);
    store.forNow = true;
    await store.save(await held());
    expect(files.databases.size).toBe(0);
    expect(await store.load()).not.toBeNull();
    await expect(store.save({ ...(await held()), account: { key: 'x' } })).rejects.toThrow('never keeps');
  });
});
