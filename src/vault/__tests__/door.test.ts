import { webcrypto } from 'node:crypto';
import { Ledger, MemoryShelf } from '@/ledger/ledger';
import { sync } from '@/ledger/sync';
import { FakeAccount } from '../__testutils__/fakeVault';
import { Door, type Doorway } from '../door';
import type { Cipher } from '../format';
import { phoneKeyStore, syncKeys, type Held, type KeyStore } from '../held';
import { webCipher } from '../webCipher';

const cipher = webCipher(webcrypto as unknown as Crypto) as unknown as Cipher;
const DAY = '2026-12-23';

/** A phone or a browser of one person: where it keeps its key and its records, and the door it goes through. */
class Device {
  text: string | null = null;
  kept: Held | null = null;
  readonly shelf = new MemoryShelf();
  constructor(readonly account: FakeAccount, readonly kind: 'phone' | 'browser') {}
  readonly store: KeyStore = (() =>
    this.kind === 'phone'
      ? phoneKeyStore(cipher, { get: async () => this.text, set: async (v) => void (this.text = v), remove: async () => void (this.text = null) })
      : { keepsAccountKey: false, load: async () => this.kept, save: async (h: Held) => void (this.kept = h), clear: async () => void (this.kept = null) })();
  /** As after closing the app: only what was kept is left. */
  door = () => new Door(cipher, this.store, this.account.api, () => 1);
  async log(word: string, held: Held) {
    const ledger = await Ledger.open(this.shelf);
    ledger.intentions.set(word, { id: word, name: word, at: 1, changed: 1 });
    await ledger.save();
    return this.run(held);
  }
  async run(held: Held) {
    const ledger = await Ledger.open(this.shelf);
    const result = await sync(ledger, syncKeys(cipher, held), this.account.api.records(held.token), () => DAY);
    return { result, words: ledger.intentions.ids().sort() };
  }
}
const opened = (way: Doorway): Held => {
  if (way.is !== 'open') throw new Error(`Not open: ${way.is}`);
  return way.held;
};
const setUp = async () => {
  const account = new FakeAccount();
  const phone = new Device(account, 'phone');
  const door = phone.door();
  const held = opened(await door.come());
  return { account, phone, door, held, code: door.code()! };
};

it('makes one key for a new account, and another phone gets in with the code', async () => {
  const { account, phone, held, code } = await setUp();
  await phone.log('one', held);
  const other = new Device(account, 'phone');
  expect(await other.door().come()).toMatchObject({ is: 'locked' });
  expect(await other.door().withRecoveryCode(code.replace(/.$/, (c) => (c === '0' ? '1' : '0')))).toEqual({ ok: false, why: 'mistake' });
  expect(other.text).toBeNull();
  const got = await other.door().withRecoveryCode(code.toLowerCase());
  expect(got.ok).toBe(true);
  expect((await other.run((await other.store.load())!)).words).toEqual(['one']);
  // Opened again, without asking the server for anything
  const before = account.seen.length;
  expect(opened(await phone.door().come()).keyNumber).toBe(1);
  expect(account.seen).toHaveLength(before);
});

it.each(['before', 'after'] as const)('never makes a second key when the answer is lost %s the server had it', async (when) => {
  const account = new FakeAccount();
  const phone = new Device(account, 'phone');
  const door = phone.door();
  const read = account.api.read;
  account.api.read = async () => {
    const state = await read();
    account.lose = when;
    return state;
  };
  await expect(door.come()).rejects.toThrow('NETWORK_ERROR');
  account.api.read = read;
  const kept = phone.text!;
  expect(JSON.parse(kept)).toMatchObject({ waiting: true });
  const held = opened(await phone.door().come());
  expect(held.waiting).toBeUndefined();
  expect(JSON.parse(kept).vaultId).toBe(held.vaultId);
  expect(account.vault).toMatchObject({ vaultId: held.vaultId, version: 1 });
});

it('gives way when another phone was first', async () => {
  const account = new FakeAccount();
  const [a, b] = [new Device(account, 'phone'), new Device(account, 'phone')];
  // Both ask before either has made one
  const [first, second] = await Promise.allSettled([a.door().come(), b.door().come()]);
  expect([first.status, second.status].sort()).toEqual(['fulfilled', 'rejected']);
  const loser = first.status === 'rejected' ? a : b;
  expect(loser.text).toBeNull();
  expect(await loser.door().come()).toMatchObject({ is: 'locked' });
});

it('asks a browser for the code before anything is locked, and never keeps the account key there', async () => {
  const account = new FakeAccount();
  const web = new Device(account, 'browser');
  const lost = await web.door().come();
  // The page was closed before they wrote it down: nothing was locked, so another is made
  const door = web.door();
  const way = await door.come();
  if (lost.is !== 'new' || way.is !== 'new') throw new Error('Not new');
  expect(way.code).not.toBe(lost.code);
  expect(account.vault).toBeNull();
  expect(await door.begin(way.held, lost.code)).toEqual({ ok: false, why: 'wrong' });
  expect(account.vault).toBeNull();
  const begun = await door.begin(way.held, way.code);
  expect(begun.ok).toBe(true);
  expect(account.vault).toMatchObject({ vaultId: way.held.vaultId });
  expect(door.code()).toBeNull();
  // What it stores: two keys that can't be read out or made into others, and the token
  for (const key of [web.kept!.records, web.kept!.ids] as CryptoKey[]) {
    expect(key.extractable).toBe(false);
    expect(['AES-GCM', 'HMAC']).toContain(key.algorithm.name);
    expect(key.usages.filter((u) => /derive|wrap/i.test(u))).toEqual([]);
    for (const format of ['raw', 'jwk'] as const) await expect(webcrypto.subtle.exportKey(format, key as never)).rejects.toThrow();
  }
  expect(Object.keys(web.kept!).sort()).toEqual(['codeKept', 'codeShown', 'ids', 'keyNumber', 'records', 'recoveryWrap', 'token', 'vaultId']);
  await expect(door.leaveKey(web.kept!)).rejects.toThrow('Only a phone');
  await expect(door.newKey(web.kept!)).rejects.toThrow('Only a phone');
});

it('lets another device in with a code that works once', async () => {
  const { account, phone, door, held } = await setUp();
  await phone.log('one', held);
  const { code } = await door.leaveKey(held);
  const web = new Device(account, 'browser');
  expect(await web.door().withTransferCode('0000')).toMatchObject({ ok: false, why: 'short' });
  const got = await web.door().withTransferCode(code);
  expect(got.ok).toBe(true);
  expect((await web.run(web.kept!)).words).toEqual(['one']);
  const again = await new Device(account, 'browser').door().withTransferCode(code);
  expect(again).toEqual({ ok: false, why: 'used' });
});

it('counts a code as kept only once it opened what the server has', async () => {
  const { account, door, held, code, phone } = await setUp();
  expect(await door.codeKept(held, code)).toMatchObject({ ok: true });
  expect(JSON.parse(phone.text!)).toMatchObject({ codeKept: 1 });
  // The server holds another wrap than this device thinks
  account.vault = { ...account.vault!, recoveryWrap: account.vault!.recoveryWrap.replace(/.{6}$/, 'AAAAAA') };
  expect(await door.codeKept(held, code)).toEqual({ ok: false, why: 'wrong' });
});

it('makes a new code: the server knows only that one', async () => {
  const { account, door, held, code } = await setUp();
  account.lose = 'before';
  await expect(door.newCode(held)).rejects.toThrow();
  // Nobody can tell whether it got through, so the phone asks them about their code again. The old one still counts
  expect((await door.kept())!.codeKept).toBeUndefined();
  expect(await door.codeKept(held, code)).toMatchObject({ ok: true });
  const next = await door.newCode(held);
  const other = new Device(account, 'phone');
  expect(await other.door().withRecoveryCode(code)).toEqual({ ok: false, why: 'wrong' });
  expect(await other.door().withRecoveryCode(door.code()!)).toMatchObject({ ok: true });
  expect(next.codeKept).toBeUndefined();
});

it('never keeps the code, on a phone either', async () => {
  const { phone, held, code } = await setUp();
  expect(phone.text).not.toContain(code);
  expect(phone.door().code()).toBeNull();
  expect(Object.keys(held.account!)).toEqual(['keys']);
});

it.each([null, 'before', 'after'] as const)('gives someone with only a browser a new code, and every entry with it (answer lost: %s)', async (when) => {
  const account = new FakeAccount();
  const web = new Device(account, 'browser');
  let door = web.door();
  const way = await door.come();
  if (way.is !== 'new') throw new Error('Not new');
  await door.begin(way.held, way.code);
  const old = web.kept!;
  await web.log('one', old);
  door = web.door();
  const { held, code } = await door.another();
  expect(await door.replace(old, held, way.code)).toEqual({ ok: false, why: 'wrong' });
  expect(web.kept).toBe(old);
  if (when) {
    // At the erasing, the most dangerous moment
    const { remove } = account.api;
    account.api.remove = (token) => {
      account.lose = when;
      return remove(token);
    };
    await expect(door.replace(old, held, code)).rejects.toThrow('NETWORK_ERROR');
    account.api.remove = remove;
    expect((await web.run(opened(await web.door().come()))).words).toEqual(['one']);
  } else expect(await door.replace(old, held, code)).toMatchObject({ ok: true });
  expect((await web.run(web.kept!)).words).toEqual(['one']);
  expect(web.kept!.instead).toBeUndefined();
  const phone = new Device(account, 'phone');
  expect(await phone.door().withRecoveryCode(way.code)).toMatchObject({ ok: false });
  const got = await phone.door().withRecoveryCode(code);
  expect(got.ok && (await phone.run(got.held)).words).toEqual(['one']);
});

it('locks everything with a new key, and the old key and code open nothing more', async () => {
  const { account, phone, door, held, code } = await setUp();
  await phone.log('one', held);
  let now = await door.newKey(held);
  expect(now.keyNumber).toBe(2);
  // Closed in the middle, and opened again
  now = (await phone.store.load())!;
  const { result } = await phone.log('two', now);
  now = (await phone.door().ended(now, result)).held;
  expect(now.previous).toBeUndefined();
  expect(account.vault).toMatchObject({ keyNumber: 2, previousWrap: null });
  expect([...account.records.rows.values()].every((r) => r.keyNumber === 2)).toBe(true);
  expect(await new Device(account, 'phone').door().withRecoveryCode(code)).toEqual({ ok: false, why: 'wrong' });
  const other = new Device(account, 'phone');
  const got = await other.door().withRecoveryCode(door.code()!);
  expect(got.ok && (await other.run(got.held)).words).toEqual(['one', 'two']);
  // The thief's phone still has key 1 and its session: the server takes nothing from it, and it learns nothing
  await expect(phone.run(held)).rejects.toThrow();
});

it.each(['before', 'after'] as const)('goes on with a new key whose answer was lost %s the server had it', async (when) => {
  const { account, phone, door, held } = await setUp();
  await phone.log('one', held);
  const read = account.api.read;
  account.api.read = async () => {
    const state = await read();
    account.lose = when;
    return state;
  };
  await expect(door.newKey(held)).rejects.toThrow('NETWORK_ERROR');
  account.api.read = read;
  const way = await phone.door().caughtUp((await phone.store.load())!);
  const now = opened(way);
  expect(now.keyNumber).toBe(2);
  expect(account.vault).toMatchObject({ keyNumber: 2 });
  expect((await phone.run(now)).words).toEqual(['one']);
});

it('puts a restored server right: the same vault, or the newer key', async () => {
  const { account, phone, door, held } = await setUp();
  const empty = new FakeAccount().copy();
  await phone.log('one', held);
  const early = account.copy();
  let now = await door.newKey(held);
  now = (await door.ended(now, (await phone.log('two', now)).result)).held;

  account.restore(early);
  await expect(phone.run(now)).rejects.toThrow();
  const seen = account.seen.length;
  const back = opened(await phone.door().caughtUp(now));
  expect(back.keyNumber).toBe(2);
  // Before it was put right, nothing but the key change went out
  expect(account.seen.slice(seen).map((s) => (JSON.parse(s) as string[])[0])).toEqual(['GET /vault', 'PUT /vault']);
  now = (await phone.door().ended(back, (await phone.run(back)).result)).held;
  const other = new Device(account, 'phone');
  const got = await other.door().withRecoveryCode(door.code()!);
  expect(got.ok && (await other.run(got.held)).words).toEqual(['one', 'two']);

  account.restore(empty);
  account.vault = null;
  account.erased = null;
  const again = opened(await phone.door().caughtUp(now));
  expect(account.vault).toMatchObject({ vaultId: now.vaultId, keyNumber: 2 });
  expect((await phone.run(again)).words).toEqual(['one', 'two']);
  expect(account.records.now).not.toBeNull();
});

it('asks before a key change ends with a record that nobody can open', async () => {
  const { account, phone, door, held } = await setUp();
  await phone.log('one', held);
  // One from before that is damaged. This phone looked at it once, long ago
  account.records.rows.set('A'.repeat(22), { id: 'A'.repeat(22), revision: 1, keyNumber: 1, box: Buffer.alloc(4096, 1).toString('base64') });
  await phone.run(held);
  const now = await door.newKey(held);
  const { result } = await phone.run(now);
  expect(await door.ended(now, result)).toEqual({ held: now, leaving: 1 });
  expect(account.vault!.previousWrap).not.toBeNull();
  expect((await door.ended(now, result, true)).held.previous).toBeUndefined();
  expect(account.vault!.previousWrap).toBeNull();
});

it('does not bring back what was erased on purpose', async () => {
  const { account, phone, door, held } = await setUp();
  await phone.log('one', held);
  await account.api.remove(held.token);
  expect(await door.caughtUp(held)).toMatchObject({ is: 'erased' });
  expect(account.vault).toBeNull();
});

it('never sends a key, a code or anything one could be made from', async () => {
  const { account, phone, door, held, code } = await setUp();
  await phone.log('one', held);
  const transfer = await door.leaveKey(held);
  const now = await door.newKey(held);
  await phone.door().ended(now, (await phone.log('two', now)).result);
  const all = account.seen.join('\n');
  const secrets = [...Object.values(now.account!.keys), code, door.code()!, transfer.code, ...[code, transfer.code].map((c) => c.replace(/-/g, '')), held.token, now.token];
  for (const secret of secrets) expect(all).not.toContain(secret);
});
