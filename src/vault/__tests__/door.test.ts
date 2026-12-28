import { webcrypto } from 'node:crypto';
import { listening } from '@/ledger/__testutils__/device';
import { Ledger, MemoryShelf } from '@/ledger/ledger';
import { makeReady, sync } from '@/ledger/sync';
import { FakeAccount } from '../__testutils__/fakeVault';
import { Door, type Doorway } from '../door';
import type { Cipher } from '../format';
import { phoneKeyStore, syncKeys, type Held, type KeyStore } from '../held';
import { webCipher } from '../webCipher';

const made: string[] = [];
const cipher = listening(webCipher(webcrypto as unknown as Crypto) as unknown as Cipher, made);
const DAY = '2026-12-23';

/** A phone or a browser of one person: where it keeps its key and its records, and the door it goes through. */
class Device {
  text: string | null = null;
  kept: Held | null = null;
  readonly shelf = new MemoryShelf();
  readonly store: KeyStore;
  constructor(readonly account: FakeAccount, kind: 'phone' | 'browser') {
    this.store =
      kind === 'phone'
        ? phoneKeyStore(cipher, { get: async () => this.text, set: async (v) => void (this.text = v), remove: async () => void (this.text = null) })
        : { keepsAccountKey: false, load: async () => this.kept, save: async (h: Held) => void (this.kept = h), clear: async () => void (this.kept = null) };
  }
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
  return { account, phone, door, held, code: made.at(-1)! };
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

it('sets a browser up without a code, and never keeps the account key there', async () => {
  const account = new FakeAccount();
  const web = new Device(account, 'browser');
  const door = web.door();
  const held = opened(await door.come());
  expect(held).toMatchObject({ code: 'unseen', keyNumber: 1 });
  expect(account.vault).toMatchObject({ vaultId: held.vaultId });
  // What it stores: two keys that can't be read out or made into others, and the token
  for (const key of [web.kept!.records, web.kept!.ids] as CryptoKey[]) {
    expect(key.extractable).toBe(false);
    expect(['AES-GCM', 'HMAC']).toContain(key.algorithm.name);
    expect(key.usages.filter((u) => /derive|wrap/i.test(u))).toEqual([]);
    for (const format of ['raw', 'jwk'] as const) await expect(webcrypto.subtle.exportKey(format, key as never)).rejects.toThrow();
  }
  expect(Object.keys(web.kept!).sort()).toEqual(['code', 'codeShown', 'ids', 'keyNumber', 'records', 'recoveryWrap', 'token', 'vaultId']);
  await expect(door.leaveKey(web.kept!)).rejects.toThrow('Only a phone');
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

it('never keeps the code, on a phone either', async () => {
  const { phone, held, code } = await setUp();
  expect(phone.text).not.toContain(code);
  expect(phone.text).not.toContain(code.replace(/-/g, ''));
  expect(Object.keys(held.account!)).toEqual(['key']);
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
  const fresh = await door.another(held, 'key');
  const agreed = await door.agree(held, fresh);
  if (!agreed.ok) throw new Error(agreed.why);
  const next = agreed.held.next!.held as Held;
  const ledger = await Ledger.open(phone.shelf);
  const ready = await makeReady(ledger, syncKeys(cipher, next), agreed.held.next!.id, (changes) => door.ready(agreed.held, changes), DAY);
  const now = await door.takePlace(agreed.held, { ...ready, after: String(account.records.revision) }, 0);
  expect(now).toMatchObject({ keyNumber: 2, previousWrap: expect.any(String) });
  const all = account.seen.join('\n');
  const secrets = [held.account!.key, now.account!.key, code, fresh, transfer.code, ...[code, fresh, transfer.code].map((c) => c.replace(/-/g, '')), held.token, now.token];
  for (const secret of secrets) expect(all).not.toContain(secret);
});

describe('the first code that anyone sees', () => {
  const opens = async (account: FakeAccount, code: string) => (await new Device(account, 'phone').door().withRecoveryCode(code)).ok;

  it('counts before it is shown, and the unseen one no longer does', async () => {
    const { account, phone, door, held, code: unseen } = await setUp();
    const first = await door.firstCode(held);
    expect([await opens(account, unseen), await opens(account, first.code!)]).toEqual([false, true]);
    expect(first.held).toMatchObject({ code: 'shown', keyNumber: 1 });
    expect(phone.text).not.toContain(first.code!);
    // Only for someone who never had one: anything later is typed back first
    await expect(door.firstCode(first.held)).rejects.toThrow('already');
    const saved = await door.saved(first.held);
    expect(saved.code).toBeUndefined();
    await expect(door.firstCode(saved)).rejects.toThrow('already');
  });

  it('never takes the place of a code that another device made', async () => {
    const { account, door, held } = await setUp();
    const second = new Device(account, 'phone');
    const there = second.door();
    const got = await there.withTransferCode((await door.leaveKey(held)).code);
    if (!got.ok) throw new Error(got.why);
    const theirs = await there.another(got.held, 'code');
    await there.agree(got.held, theirs);
    const first = await door.firstCode(held);
    expect(first.code).toBeNull();
    expect(first.held.code).toBeUndefined();
    expect(await opens(account, theirs)).toBe(true);
  });

  it('nor one that is made at the very same moment', async () => {
    const { account, door, held } = await setUp();
    const there = new Device(account, 'phone').door();
    const got = await there.withTransferCode((await door.leaveKey(held)).code);
    if (!got.ok) throw new Error(got.why);
    const theirs = await there.another(got.held, 'code');
    const { take, begin } = account.api;
    // The other device's last step comes between this one's first and last
    account.api.begin = async (...args) => {
      const waiting = account.next!;
      await begin(...args);
      const mine = account.next!;
      account.next = waiting;
      await take({ next: waiting.id } as never, got.held.token);
      account.next = mine;
    };
    const first = await door.firstCode(held).catch((error: unknown) => error);
    expect(first).toMatchObject({ code: null });
    expect(await opens(account, theirs)).toBe(true);
  });

  it.each(['before', 'after'] as const)('is still to be made when the answer to the last step is lost (%s)', async (when) => {
    const { account, phone, door, held } = await setUp();
    account.cut = { what: 'POST /next/take', when };
    await expect(door.firstCode(held)).rejects.toThrow('NETWORK_ERROR');
    // After a restart too: nobody saw a code, and what is on the server isn't taken for another device's
    const kept = (await phone.store.load())!;
    expect(kept.code).toBe('unseen');
    const first = await phone.door().firstCode(kept);
    expect(await opens(account, first.code!)).toBe(true);
    expect(first.held.trying).toBeUndefined();
  });
});
