import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';

import { fromBase64, fromUtf8, joined, readU32, sameBytes, toBase64, toBase64Url, u32, utf8, uuidBytes } from './bytes';

/**
 * How an entry is locked. One format, written down with test values in
 * routines-goals/FORMAT.md, so that a reviewer or another language can check
 * it. Nothing here is a method of our own: AES-256-GCM, HKDF and HMAC with
 * SHA-256, put together as that page says.
 *
 * A change here is a change for every record there is. The first byte says
 * which format a box has, and an app that meets a number it doesn't know
 * leaves the record alone. Another format has labels of its own (`v2`), so
 * that no key is ever used for two.
 */
export const FORMAT = 1;

const NONCE = 12;
const TAG = 16;
/** Its format, its nonce and its tag: what a box has besides what is locked. */
const AROUND = 1 + NONCE + TAG;

/** The only lengths a record's box can have, so its length says little. */
export const BOX_SIZES = [4096, 16384, 65536] as const;
/** The most JSON one box can hold, in bytes. */
export const MOST_IN_A_BOX = BOX_SIZES[BOX_SIZES.length - 1] - AROUND - 4;

/**
 * AES-256-GCM as the device has it: WebCrypto in a browser, `expo-crypto` on a
 * phone. `Key` is whatever that keeps a key in, which may be something nobody
 * can read back out.
 */
export interface Cipher<Key = unknown> {
  key(raw: Uint8Array): Promise<Key>;
  /** The locked bytes with the 16 byte tag after them. */
  lock(key: Key, nonce: Uint8Array, plain: Uint8Array, tied: Uint8Array): Promise<Uint8Array>;
  /** Throws when the key, the nonce, the bytes or what they're tied to isn't what it was. */
  open(key: Key, nonce: Uint8Array, locked: Uint8Array, tied: Uint8Array): Promise<Uint8Array>;
  random(length: number): Uint8Array;
  /** A key for `mac`, which can't be read back out where the device allows that. */
  macKey(raw: Uint8Array): Promise<Key>;
  /** HMAC-SHA-256. */
  mac(key: Key, bytes: Uint8Array): Promise<Uint8Array>;
}

/** A box this app can't open. `newer`: it was made by a newer app, so nothing is wrong with it. */
export class CannotOpen extends Error {
  constructor(readonly why: 'newer' | 'broken') {
    super(why === 'newer' ? 'Locked by a newer version of the app' : "The box and its key don't belong together");
    this.name = 'CannotOpen';
  }
}

/** One key out of another, for one purpose. */
export const derived = (from: Uint8Array, purpose: string, length = 32): Uint8Array =>
  hkdf(sha256, from, undefined, utf8(`muhasabah/v1/${purpose}`), length);

/**
 * The four things an account key is used for. The server only ever learns the
 * hash of the last. A browser keeps the first two, in a form nobody can read
 * out, and the last; never the account key or the wrap key.
 */
export const recordKey = (accountKey: Uint8Array): Uint8Array => derived(accountKey, 'records');
export const idKey = (accountKey: Uint8Array): Uint8Array => derived(accountKey, 'ids');
export const wrapKey = (accountKey: Uint8Array): Uint8Array => derived(accountKey, 'wrap');
export const writeToken = (accountKey: Uint8Array): Uint8Array => derived(accountKey, 'write');
export const tokenHash = (token: Uint8Array): string => toBase64(sha256(token));

/**
 * What the server calls a record: worked out from its name with the id key, so
 * two phones without internet make the same record for the same day, and
 * nobody else can tell which day it is.
 */
export async function recordId<Key>(cipher: Cipher<Key>, ids: Key, name: string): Promise<Uint8Array> {
  if (!isName(name)) throw new RangeError('Not a name a record can have');
  return (await cipher.mac(ids, utf8(name))).slice(0, 16);
}
/**
 * A kind and an id in plain letters, and for a day its date and part. Written
 * one way only: another alphabet's digits or the same letter spelt otherwise
 * would give the same thing two records.
 */
export const isName = (name: string): boolean => /^(day\/\d{4}-\d{2}-\d{2}\/[1-9]\d{0,2}|(?!day\/)[a-z]+\/[a-zA-Z0-9.-]{1,64})$/.test(name);

/** Which part of a day: 1, and 2 on for the rare day that outgrows its box. */
export const dayName = (day: string, part = 1): string => `day/${day}/${part}`;

/** Where a record belongs. The server can't answer with another record, another account's, or another key's. */
export interface RecordPlace {
  vaultId: string;
  id: Uint8Array;
  keyNumber: number;
}

const tiedTo = (what: string, ...parts: Uint8Array[]): Uint8Array =>
  joined(utf8(`muhasabah/v1/${what}`), Uint8Array.of(0), ...parts);
const recordTie = (place: RecordPlace): Uint8Array =>
  tiedTo('record', uuidBytes(place.vaultId), place.id, u32(place.keyNumber));

async function boxed<Key>(cipher: Cipher<Key>, key: Key, plain: Uint8Array, tied: Uint8Array): Promise<Uint8Array> {
  const nonce = cipher.random(NONCE);
  return joined(Uint8Array.of(FORMAT), nonce, await cipher.lock(key, nonce, plain, tied));
}

async function unboxed<Key>(cipher: Cipher<Key>, key: Key, box: Uint8Array, tied: Uint8Array): Promise<Uint8Array> {
  if (box.length <= AROUND) throw new CannotOpen('broken');
  if (box[0] !== FORMAT) throw new CannotOpen(box[0] > FORMAT ? 'newer' : 'broken');
  try {
    return await cipher.open(key, box.subarray(1, 1 + NONCE), box.subarray(1 + NONCE), tied);
  } catch {
    throw new CannotOpen('broken');
  }
}

/**
 * What is inside a record's box. Another name than the id belongs to, a
 * counter that isn't a whole number from 1, or no contents: not a record.
 */
export interface Sealed {
  /** The record's name. It has to give the id it came under. */
  n: string;
  /** Goes up with every change, so a device notices when it's handed an old copy. */
  c: number;
  /** What it holds. Something removed leaves its id and when, never nothing at all. */
  d: Record<string, unknown>;
  /** Of a day's first part: how many parts there are, so a missing one is noticed. */
  p?: number;
  /** A field a newer app added is kept and sent back as it was. */
  [other: string]: unknown;
}

export type BoxSize = (typeof BOX_SIZES)[number];
/** The box that so much JSON needs, or undefined when it's more than one can hold. */
export const sizeFor = (jsonBytes: number, atLeast: BoxSize = BOX_SIZES[0]): BoxSize | undefined => BOX_SIZES.find((box) => box >= atLeast && jsonBytes + 4 + AROUND <= box);

/** Null when it doesn't fit in the biggest box, and has to go on in another part. */
export function padded(text: string, atLeast?: BoxSize): Uint8Array | null {
  const bytes = utf8(text);
  const size = sizeFor(bytes.length, atLeast);
  if (!size) return null;
  const plain = new Uint8Array(size - AROUND);
  plain.set(u32(bytes.length));
  plain.set(bytes, 4);
  return plain;
}

/** What was filled up. Refuses a length that can't be, and anything but zeros after it: no app writes that. */
export function unpadded(plain: Uint8Array): string {
  const length = plain.length < 4 ? -1 : readU32(plain);
  if (length < 0 || length > plain.length - 4) throw new CannotOpen('broken');
  for (let i = 4 + length; i < plain.length; i++) if (plain[i] !== 0) throw new CannotOpen('broken');
  try {
    return fromUtf8(plain.subarray(4, 4 + length));
  } catch {
    throw new CannotOpen('broken');
  }
}

/** Locks a record. Throws a RangeError when it's more than one box can hold. */
export async function lockRecord<Key>(
  cipher: Cipher<Key>,
  key: Key,
  place: RecordPlace,
  sealed: Sealed,
  atLeast?: BoxSize
): Promise<Uint8Array> {
  const plain = padded(JSON.stringify(sealed), atLeast);
  if (!plain) throw new RangeError('More than one box can hold');
  return boxed(cipher, key, plain, recordTie(place));
}

/** Opens a record, and makes sure it is the one that belongs under this id. */
export async function openRecord<Key>(
  cipher: Cipher<Key>,
  keys: { records: Key; ids: Key },
  place: RecordPlace,
  box: Uint8Array
): Promise<Sealed> {
  if (box[0] === FORMAT && !(BOX_SIZES as readonly number[]).includes(box.length)) throw new CannotOpen('broken');
  const text = unpadded(await unboxed(cipher, keys.records, box, recordTie(place)));
  let sealed: Partial<Sealed> | null;
  try {
    sealed = JSON.parse(text) as Partial<Sealed> | null;
  } catch {
    throw new CannotOpen('broken');
  }
  const { n, c, d } = sealed ?? {};
  const isRecord = typeof n === 'string' && isName(n) && Number.isSafeInteger(c) && c! >= 1 && typeof d === 'object' && d !== null && !Array.isArray(d);
  if (!isRecord || !sameBytes(await recordId(cipher, keys.ids, n), place.id)) throw new CannotOpen('broken');
  return sealed as Sealed;
}

/** What a wrapped key is for. One can't be passed off as another. */
export type WrapFor = 'recovery-wrap' | 'previous-wrap' | 'transfer-wrap' | 'scan-wrap';

const wrapTie = (what: WrapFor, vaultId: string, keyNumber: number): Uint8Array =>
  tiedTo(what, uuidBytes(vaultId), u32(keyNumber));

/**
 * A 32 byte key locked with another. `keyNumber` is the account key's: the one
 * inside for `recovery-wrap` and `transfer-wrap`, the one that locks for
 * `previous-wrap`.
 */
export async function wrap(
  cipher: Cipher,
  what: WrapFor,
  withKey: Uint8Array,
  secret: Uint8Array,
  vaultId: string,
  keyNumber: number
): Promise<string> {
  if (secret.length !== 32) throw new RangeError('A key is 32 bytes');
  return toBase64(await boxed(cipher, await cipher.key(withKey), secret, wrapTie(what, vaultId, keyNumber)));
}

export async function unwrap(
  cipher: Cipher,
  what: WrapFor,
  withKey: Uint8Array,
  wrapped: string,
  vaultId: string,
  keyNumber: number
): Promise<Uint8Array> {
  const secret = await unboxed(cipher, await cipher.key(withKey), fromBase64(wrapped), wrapTie(what, vaultId, keyNumber));
  if (secret.length !== 32) throw new CannotOpen('broken');
  return secret;
}

/**
 * What waits for another device under a one-time code: the account key, and
 * after it one byte that says whether nobody has a recovery code yet (1) or
 * somebody may (0). It is always there, so the length says nothing.
 */
export async function lockTransfer(cipher: Cipher, withKey: Uint8Array, { accountKey, unseen }: { accountKey: Uint8Array; unseen: boolean }, vaultId: string, keyNumber: number): Promise<string> {
  if (accountKey.length !== 32) throw new RangeError('A key is 32 bytes');
  const plain = joined(accountKey, Uint8Array.of(unseen ? 1 : 0));
  return toBase64(await boxed(cipher, await cipher.key(withKey), plain, wrapTie('transfer-wrap', vaultId, keyNumber)));
}
/** `unseen` is false when an app from before that byte left the key. */
export async function openTransfer(cipher: Cipher, withKey: Uint8Array, box: string, vaultId: string, keyNumber: number): Promise<{ accountKey: Uint8Array; unseen: boolean }> {
  const plain = await unboxed(cipher, await cipher.key(withKey), fromBase64(box), wrapTie('transfer-wrap', vaultId, keyNumber));
  if (plain.length !== 32 && plain.length !== 33) throw new CannotOpen('broken');
  return { accountKey: plain.slice(0, 32), unseen: plain[32] === 1 };
}

/**
 * The account key for a new device that was scanned: as for `transfer-wrap`,
 * and after it the address of the account it is for, so that the new device
 * can say whose entries these are in the words of the phone, not the server.
 */
export async function lockForScan(cipher: Cipher, withKey: Uint8Array, { accountKey, unseen, email }: ForScan, vaultId: string, keyNumber: number): Promise<Uint8Array> {
  if (accountKey.length !== 32) throw new RangeError('A key is 32 bytes');
  const plain = joined(accountKey, Uint8Array.of(unseen ? 1 : 0), utf8(email));
  return boxed(cipher, await cipher.key(withKey), plain, wrapTie('scan-wrap', vaultId, keyNumber));
}
export async function openForScan(cipher: Cipher, withKey: Uint8Array, box: Uint8Array, vaultId: string, keyNumber: number): Promise<ForScan> {
  const plain = await unboxed(cipher, await cipher.key(withKey), box, wrapTie('scan-wrap', vaultId, keyNumber));
  if (plain.length < 34 || plain[32]! > 1) throw new CannotOpen('broken');
  try {
    return { accountKey: plain.slice(0, 32), unseen: plain[32] === 1, email: fromUtf8(plain.subarray(33)) };
  } catch {
    throw new CannotOpen('broken');
  }
}
export interface ForScan {
  accountKey: Uint8Array;
  /** Nobody has a recovery code yet. */
  unseen: boolean;
  email: string;
}

export const idForServer = (id: Uint8Array): string => toBase64Url(id);
