import { webcrypto } from 'node:crypto';

import { sha256 } from '@noble/hashes/sha2';
import { checkOf } from '@/ledger/sync';
import { fromBase64, fromBase64Url, toBase64, toBase64Url } from '../bytes';
import {
  readRecoveryCode,
  readTransferCode,
  recoveryCode,
  recoveryKey,
  transferBytes,
  transferCode,
  transferId,
  transferKey,
} from '../codes';
import {
  type BoxSize,
  CannotOpen,
  type Cipher,
  dayName,
  idForServer,
  idKey,
  isName,
  lockRecord,
  MOST_IN_A_BOX,
  openRecord,
  padded,
  recordId,
  recordKey,
  type Sealed,
  tokenHash,
  unwrap,
  wrap,
  type WrapFor,
  wrapKey,
  writeToken,
} from '../format';
import { webCipher } from '../webCipher';

import values from './format-test-values.json';

/**
 * The values were made by Node's own crypto, by a script that shares no code
 * with the app (routines-goals/make-format-values.mjs), so these say that two
 * separate ways of writing the format agree to the byte.
 */
const real = webCipher(webcrypto as unknown as Crypto);
/** The same, with the "random" part given, so a box comes out the same each time. */
const withNonce = (hex: string): Cipher => ({
  ...(real as Cipher),
  random: () => Uint8Array.from(hex.match(/../g)!.map((byte) => parseInt(byte, 16))),
});
const hexSha = async (bytes: Uint8Array): Promise<string> =>
  [...new Uint8Array(await webcrypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

const { vaultId } = values;
const accountKey = (number: number): Uint8Array =>
  fromBase64(values.keys.find((key) => key.keyNumber === number)!.accountKey);

const idsOf = (number: number) => real.macKey(idKey(accountKey(number)));
const idOf = async (name: string, number = 1) => recordId(real, await idsOf(number), name);
const keysOf = async (number: number) => ({ records: await real.key(recordKey(accountKey(number))), ids: await idsOf(number) });

describe('keys', () => {
  it.each(values.keys)('makes the four keys of account key $keyNumber', (key) => {
    const from = fromBase64(key.accountKey);
    expect(toBase64(recordKey(from))).toBe(key.recordKey);
    expect(toBase64(idKey(from))).toBe(key.idKey);
    expect(toBase64(wrapKey(from))).toBe(key.wrapKey);
    expect(toBase64(writeToken(from))).toBe(key.writeToken);
    expect(tokenHash(writeToken(from))).toBe(key.writeTokenHash);
  });

  it.each(values.recordIds)('names $name with key $keyNumber', async ({ keyNumber, name, id }) => {
    expect(isName(name)).toBe(true);
    expect(idForServer(await idOf(name, keyNumber))).toBe(id);
    expect(toBase64Url(fromBase64Url(id))).toBe(id);
  });

  it.each(values.refusedNames)('refuses the name "%s"', async (name) => {
    expect(isName(name)).toBe(false);
    await expect(idOf(name)).rejects.toThrow(RangeError);
  });

  it('names a day and its parts', () => {
    expect([dayName('2026-12-22'), dayName('2026-12-22', 2)]).toEqual(['day/2026-12-22/1', 'day/2026-12-22/2']);
  });
});

describe('records', () => {
  type Value = (typeof values.records)[number];
  const sealedOf = (value: Value): Sealed =>
    'json' in value && value.json
      ? (JSON.parse(value.json) as Sealed)
      : { n: value.name, c: 1, d: { pad: 'a'.repeat((value as { letters: number }).letters) } };
  const placeOf = (value: Pick<Value, 'id' | 'keyNumber'>) => ({ vaultId, id: fromBase64Url(value.id), keyNumber: value.keyNumber });

  it.each(values.records)('$note', async (value) => {
    const cipher = withNonce(value.nonce);
    const keys = await keysOf(value.keyNumber);
    const box = await lockRecord(cipher, keys.records, placeOf(value), sealedOf(value), (value as { atLeast?: BoxSize }).atLeast);

    expect(box.length).toBe(value.boxBytes);
    expect(await hexSha(box)).toBe(value.boxSha256);
    if ('box' in value) expect(toBase64(box)).toBe(value.box);
    expect(await openRecord(cipher, keys, placeOf(value), box)).toEqual(sealedOf(value));
  });

  it.each(values.refusedInside)('refuses one that opens but holds: $note', async (value) => {
    await expect(openRecord(real, await keysOf(1), placeOf(value), fromBase64(value.box))).rejects.toMatchObject({ why: 'broken' });
  });

  it('never locks twice the same way', async () => {
    const [value] = values.records;
    const key = await real.key(recordKey(accountKey(1)));
    const lock = () => lockRecord(real, key, placeOf(value), sealedOf(value));
    expect(toBase64(await lock())).not.toBe(toBase64(await lock()));
  });

  it('opens only where it belongs, and only as it was', async () => {
    const [value] = values.records;
    const box = fromBase64(value.box!);
    const place = placeOf(value);
    const key = await keysOf(1);
    const refused = (work: Promise<unknown>) => expect(work).rejects.toMatchObject({ why: 'broken' });

    await refused(openRecord(real, key, { ...place, id: await idOf('day/2026-12-21/1') }, box));
    await refused(openRecord(real, key, { ...place, keyNumber: 2 }, box));
    await refused(openRecord(real, key, { ...place, vaultId: '6f1c2d3e-4a5b-4c6d-8e7f-90a1b2c3d4e6' }, box));
    await refused(openRecord(real, await keysOf(2), place, box));
    await refused(openRecord(real, key, place, box.subarray(0, 20)));
    await refused(openRecord(real, key, place, box.subarray(0, box.length - 1)));
    for (const at of [1, 13, 2000, box.length - 1]) {
      const changed = box.slice();
      changed[at] ^= 1;
      await refused(openRecord(real, key, place, changed));
    }
    const newer = box.slice();
    newer[0] = 2;
    await expect(openRecord(real, key, place, newer)).rejects.toMatchObject({ why: 'newer' });
    await expect(openRecord(real, key, place, newer)).rejects.toBeInstanceOf(CannotOpen);
  });

  it('says so when a day needs a second part', async () => {
    const [value] = values.records;
    const key = await real.key(recordKey(accountKey(1)));
    expect(padded('a'.repeat(MOST_IN_A_BOX))).not.toBeNull();
    expect(padded('a'.repeat(MOST_IN_A_BOX + 1))).toBeNull();
    await expect(
      lockRecord(real, key, placeOf(value), { n: value.name, c: 1, d: { pad: 'a'.repeat(MOST_IN_A_BOX) } })
    ).rejects.toThrow(RangeError);
  });
});

describe('wrapped keys', () => {
  it.each(values.wraps)('$for, key $keyNumber', async (value) => {
    const withKey = fromBase64(value.withKey);
    const secret = fromBase64(value.secret);
    const what = value.for as WrapFor;
    expect(await wrap(withNonce(value.nonce), what, withKey, secret, vaultId, value.keyNumber)).toBe(value.box);
    expect(toBase64(await unwrap(real as Cipher, what, withKey, value.box, vaultId, value.keyNumber))).toBe(value.secret);
    // Not for another purpose, and not under another number.
    const other = what === 'recovery-wrap' ? 'previous-wrap' : 'recovery-wrap';
    await expect(unwrap(real as Cipher, other, withKey, value.box, vaultId, value.keyNumber)).rejects.toThrow(CannotOpen);
    await expect(unwrap(real as Cipher, what, withKey, value.box, vaultId, value.keyNumber + 1)).rejects.toThrow(CannotOpen);
  });
});

describe('codes', () => {
  const recovery = values.recoveryCode;
  const transfer = values.transferCode;

  it('writes and reads the recovery code', () => {
    expect(recoveryCode(fromBase64(recovery.bytes))).toBe(recovery.code);
    expect(recovery.code).toMatch(/^(\w{4}-){6}\w{4}$/);
    for (const typed of [recovery.code, ...recovery.alsoRead]) {
      const read = readRecoveryCode(typed);
      expect(read.ok && toBase64(read.bytes)).toBe(recovery.bytes);
    }
    expect(toBase64(recoveryKey(fromBase64(recovery.bytes), vaultId))).toBe(recovery.key);
    expect(recovery.refused.map((typed) => readRecoveryCode(typed).ok)).toEqual(recovery.refused.map(() => false));
  });

  it('says what is wrong with one', () => {
    const why = (typed: string) => {
      const read = readRecoveryCode(typed);
      return read.ok ? null : read.why;
    };
    expect(recovery.refused.map(why)).toEqual(['mistake', 'short', 'long', 'character']);
  });

  it('writes and reads the transfer code', () => {
    const bytes = fromBase64(transfer.bytes);
    expect(transferCode(bytes)).toBe(transfer.code);
    const read = readTransferCode(transfer.code.toLowerCase());
    expect(read.ok && toBase64(read.bytes)).toBe(transfer.bytes);
    expect(idForServer(transferId(bytes, vaultId))).toBe(transfer.id);
    expect(toBase64(transferKey(bytes, vaultId))).toBe(transfer.key);
    expect(transfer.refused.map((typed) => readTransferCode(typed).ok)).toEqual(transfer.refused.map(() => false));
  });

  it('reads back whatever it writes, and catches nearly every single wrong letter', () => {
    let missed = 0;
    let tried = 0;
    for (let i = 0; i < 40; i++) {
      const bytes = real.random(16);
      const code = recoveryCode(bytes);
      const read = readRecoveryCode(code);
      expect(read.ok && toBase64(read.bytes)).toBe(toBase64(bytes));
      const short = transferCode(real.random(13));
      const again = readTransferCode(short);
      expect(again.ok && transferCode(transferBytes(again.bytes))).toBe(short);
      for (let at = 0; at < code.length; at++) {
        if (code[at] === '-') continue;
        tried += 1;
        if (readRecoveryCode(code.slice(0, at) + (code[at] === '5' ? '6' : '5') + code.slice(at + 1)).ok) missed += 1;
      }
    }
    // One in 1,024 gets past the check, and then the key doesn't open anything.
    expect(missed / tried).toBeLessThan(0.02);
  });
});

it('the check of a new key goes by the bytes of the ids, not by their text', () => {
  const { boxes, check, ofNone } = values.nextCheck;
  const made = boxes.map(({ id, fill }) => ({ id: fromBase64Url(id), hash: sha256(new Uint8Array(4096).fill(fill).fill(1, 0, 1)) }));
  expect(checkOf(made)).toBe(check);
  expect(checkOf([])).toBe(ofNone);
});
