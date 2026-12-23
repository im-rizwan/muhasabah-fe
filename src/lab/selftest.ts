/* Only on the branch lab-vault, which is never merged: the vault on a real phone's system, said line by line to the log. */
import { sha256 } from '@noble/hashes/sha2';
import { Platform, Settings } from 'react-native';
import { Keep, type Account } from '@/ledger/keep';
import { openShelf, removeShelf } from '@/ledger/shelf';
import { WORLD } from '@/ledger/world';
import { createKeyValueStorage } from '@/services/kv-storage';
import { fromBase64, fromBase64Url, toBase64, toBase64Url } from '@/vault/bytes';
import { deviceCipher } from '@/vault/device-cipher';
import { idForServer, idKey, lockRecord, openRecord, recordId, recordKey, tokenHash, unwrap, wrap, wrapKey, writeToken, type BoxSize, type Cipher, type Sealed, type WrapFor } from '@/vault/format';
import type { KeyStore } from '@/vault/held';
import { keyStore } from '@/vault/key-store';
import { FakeAccount } from '@/vault/__testutils__/fakeVault';
import values from './values.json';

const MARK = 'LEAKMARKzebra';
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
let all = '';
function say(line: string) {
  all += `${line}\n`;
  if (Platform.OS === 'ios') Settings.set({ lab: all });
  console.log(`[lab] ${line}`);
}
async function check(what: string, work: () => Promise<unknown> | unknown) {
  const from = Date.now();
  try {
    const extra = await work();
    say(`PASS ${what}${typeof extra === 'string' ? ` (${extra})` : ''} ${Date.now() - from} ms`);
  } catch (error) {
    say(`FAIL ${what}: ${String((error as Error)?.message ?? error).slice(0, 300)}`);
  }
}
const equal = (a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)?.slice(0, 90)} is not ${JSON.stringify(b)?.slice(0, 90)}`);
};
const refused = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch {
    return;
  }
  throw new Error('It opened');
};

const ACCOUNT: Account = { id: 'lab-user', email: 'lab@example.com', isEmailVerified: true, lastLoginAt: null, isActive: true, createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' };
/** Outlives the app only in memory: a second start of `keep` in the same run. */
const server = new FakeAccount();
const makeKeep = () => new Keep({ openShelf, removeShelf, cipher: deviceCipher, keyStore: keyStore as (c: Cipher, u: string) => KeyStore, api: server.api, world: WORLD, changed: () => undefined });
const ask = async (keep: Keep, method: 'GET' | 'POST', path: string, body?: unknown) => {
  const answer = await keep.ask({ method, path, body });
  if (answer.status >= 400) throw new Error(JSON.stringify(answer.body));
  return (answer.body as { data: any }).data;
};

export async function selftest(): Promise<void> {
  say(`START ${Platform.OS} ${Platform.Version}`);
  const real = deviceCipher()!;
  const ak = (n: number) => fromBase64(values.keys.find((k) => k.keyNumber === n)!.accountKey);
  await check('text goes to bytes and back, and what is no text is refused', () => {
    equal(new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode('Āʼishah · صلاة')), 'Āʼishah · صلاة');
    let bad = false;
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array([0xff, 0xfe, 0x41]));
    } catch {
      bad = true;
    }
    equal(bad, true);
  });
  await check('random numbers differ', () => {
    const seen = new Set(Array.from({ length: 200 }, () => hex(real.random(12))));
    equal(seen.size, 200);
  });
  await check('the four keys of an account key', () => {
    for (const k of values.keys) {
      const from = fromBase64(k.accountKey);
      equal([recordKey(from), idKey(from), wrapKey(from), writeToken(from)].map(toBase64), [k.recordKey, k.idKey, k.wrapKey, k.writeToken]);
      equal(tokenHash(writeToken(from)), k.writeTokenHash);
    }
  });
  await check('the ids of records', async () => {
    for (const { keyNumber, name, id } of values.recordIds) equal(idForServer(await recordId(real, await real.macKey(idKey(ak(keyNumber))), name)), id);
    return `${values.recordIds.length}`;
  });
  const vaultId = values.vaultId;
  const pair = async (n: number) => ({ records: await real.key(recordKey(ak(n))), ids: await real.macKey(idKey(ak(n))) });
  await check('every box as the second program made it, and opened again', async () => {
    for (const v of values.records as { nonce: string; json?: string; letters?: number; name: string; id: string; keyNumber: number; atLeast?: BoxSize; boxSha256: string }[]) {
      const sealed = v.json ? (JSON.parse(v.json) as Sealed) : ({ n: v.name, c: 1, d: { pad: 'a'.repeat(v.letters!) } } as Sealed);
      const nonce = Uint8Array.from(v.nonce.match(/../g)!, (x) => parseInt(x, 16));
      const keys = await pair(v.keyNumber);
      const place = { vaultId, id: fromBase64Url(v.id), keyNumber: v.keyNumber };
      const box = await lockRecord({ ...real, random: () => nonce }, keys.records, place, sealed, v.atLeast);
      equal(hex(sha256(box)), v.boxSha256);
      equal(await openRecord(real, keys, place, box), sealed);
      const changed = box.slice();
      changed[20] ^= 1;
      await refused(openRecord(real, keys, place, changed));
      await refused(openRecord(real, keys, { ...place, keyNumber: 3 - v.keyNumber }, box));
    }
    return `${values.records.length}`;
  });
  await check('boxes that must be refused', async () => {
    const keys = await pair(1);
    for (const v of values.refusedInside) await refused(openRecord(real, keys, { vaultId, id: fromBase64Url(v.id), keyNumber: 1 }, fromBase64(v.box)));
    return `${values.refusedInside.length}`;
  });
  await check('wrapped keys', async () => {
    for (const w of values.wraps) {
      equal(toBase64(await unwrap(real, w.for as WrapFor, fromBase64(w.withKey), w.box, vaultId, w.keyNumber)), w.secret);
      const nonce = Uint8Array.from(w.nonce.match(/../g)!, (x) => parseInt(x, 16));
      equal(await wrap({ ...real, random: () => nonce }, w.for as WrapFor, fromBase64(w.withKey), fromBase64(w.secret), vaultId, w.keyNumber), w.box);
    }
  });
  await check('a year of boxes opened', async () => {
    const keys = await pair(1);
    const boxes = [];
    for (let n = 0; n < 365; n++) {
      const name = `day/${new Date(Date.UTC(2026, 0, 1) + n * 86_400_000).toISOString().slice(0, 10)}/1`;
      const id = await recordId(real, keys.ids, name);
      boxes.push({ id, box: await lockRecord(real, keys.records, { vaultId, id, keyNumber: 1 }, { n: name, c: 1, d: { pad: 'a'.repeat(3000) } }) });
    }
    const from = Date.now();
    await Promise.all(boxes.map(({ id, box }) => openRecord(real, keys, { vaultId, id, keyNumber: 1 }, box)));
    return `opening took ${Date.now() - from} ms`;
  });
  const store = createKeyValueStorage('lab');
  await check('small storage stays on the phone', () => {
    if (!store.persistent) throw new Error('memory only');
    const was = store.getString('mark');
    store.set('mark', `${MARK}-kv`);
    return was ? 'it was there from the last start' : 'first start';
  });
  await check('the whole of it: made, logged, sent, closed, opened again', async () => {
    let keep = makeKeep();
    await keep.open(ACCOUNT);
    await new Promise((r) => setTimeout(r, 1500));
    const kept = await ask(keep, 'GET', '/customization/intentions');
    const before = (kept as { name: string }[]).filter((i) => i.name.startsWith(MARK)).length;
    await ask(keep, 'POST', '/customization/intentions', { name: `${MARK}-${Date.now()}` });
    await keep.send();
    const state = keep.state.getState();
    if (state.failed || state.waiting) throw new Error(JSON.stringify(state));
    await keep.close();
    keep = makeKeep();
    await keep.open(ACCOUNT);
    await new Promise((r) => setTimeout(r, 500));
    const after = ((await ask(keep, 'GET', '/customization/intentions')) as { name: string }[]).filter((i) => i.name.startsWith(MARK)).length;
    equal(after, before + 1);
    if (server.seen.join().includes(MARK)) throw new Error('readable on the server');
    const number = server.vault!.keyNumber;
    const fresh = await keep.another('key');
    equal(((await keep.agree(fresh)) as { ok: boolean }).ok, true);
    equal([server.vault!.keyNumber, keep.state.getState().changingKey], [number + 1, false]);
    await keep.close();
    return `${before} from the last start`;
  });
  void toBase64Url;
  say('END');
}
