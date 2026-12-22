import { hkdf } from '@noble/hashes/hkdf';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha2';

import { fromBase64, joined, readU32, sameBytes, toBase64, toBase64Url, u32, utf8, uuidBytes } from './bytes';

/**
 * How an entry is locked. One format, written down with test values in
 * routines-goals/FORMAT.md, so that a reviewer or another language can check
 * it. Nothing here is a method of our own: AES-256-GCM, HKDF and HMAC with
 * SHA-256, put together as that page says.
 *
 * A change here is a change for every record there is. The first byte says
 * which format a box has, and an app that meets a number it doesn't know
 * leaves the record alone.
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

/** The three things an account key is used for. The server only ever learns the hash of the third. */
export const recordKey = (accountKey: Uint8Array): Uint8Array => derived(accountKey, 'records');
export const wrapKey = (accountKey: Uint8Array): Uint8Array => derived(accountKey, 'wrap');
export const writeToken = (accountKey: Uint8Array): Uint8Array => derived(accountKey, 'write');
export const writeTokenHash = (accountKey: Uint8Array): string => toBase64(sha256(writeToken(accountKey)));

/**
 * What the server calls a record: worked out from its name with the id key, so
 * two phones without internet make the same record for the same day, and
 * nobody else can tell which day it is.
 */
export const recordId = (idKey: Uint8Array, name: string): Uint8Array =>
  hmac(sha256, idKey, utf8(name)).slice(0, 16);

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
  if (box.length < AROUND) throw new CannotOpen('broken');
  if (box[0] !== FORMAT) throw new CannotOpen(box[0] > FORMAT ? 'newer' : 'broken');
  try {
    return await cipher.open(key, box.subarray(1, 1 + NONCE), box.subarray(1 + NONCE), tied);
  } catch {
    throw new CannotOpen('broken');
  }
}

/** What is inside a record's box. */
export interface Sealed {
  /** The record's name. It has to give the id it came under. */
  n: string;
  /** Goes up with every change, so a device notices when it's handed an old copy. */
  c: number;
  /** What it holds, or null once the whole thing was removed. */
  d: Record<string, unknown> | null;
  /** A field a newer app added is kept and sent back as it was. */
  [other: string]: unknown;
}

/** Null when it doesn't fit in the biggest box, and has to go on in another part. */
export function padded(text: string): Uint8Array | null {
  const bytes = utf8(text);
  const size = BOX_SIZES.find((box) => bytes.length + 4 + AROUND <= box);
  if (!size) return null;
  const plain = new Uint8Array(size - AROUND);
  plain.set(u32(bytes.length));
  plain.set(bytes, 4);
  return plain;
}

export function unpadded(plain: Uint8Array): string {
  const length = plain.length < 4 ? -1 : readU32(plain);
  if (length < 0 || length > plain.length - 4) throw new CannotOpen('broken');
  return new TextDecoder().decode(plain.subarray(4, 4 + length));
}

/** Locks a record. Throws a RangeError when it's more than one box can hold. */
export async function lockRecord<Key>(
  cipher: Cipher<Key>,
  key: Key,
  place: RecordPlace,
  sealed: Sealed
): Promise<Uint8Array> {
  const plain = padded(JSON.stringify(sealed));
  if (!plain) throw new RangeError('More than one box can hold');
  return boxed(cipher, key, plain, recordTie(place));
}

export async function openRecord<Key>(
  cipher: Cipher<Key>,
  key: Key,
  place: RecordPlace,
  box: Uint8Array
): Promise<Sealed> {
  const text = unpadded(await unboxed(cipher, key, box, recordTie(place)));
  try {
    const sealed = JSON.parse(text) as Sealed;
    if (typeof sealed.n === 'string' && Number.isInteger(sealed.c) && typeof sealed.d === 'object') return sealed;
  } catch {
    // Falls through: it opened, but there's no record in it.
  }
  throw new CannotOpen('broken');
}

/** What a wrapped key is for. One can't be passed off as another. */
export type WrapFor = 'recovery-wrap' | 'id-wrap' | 'previous-wrap' | 'transfer-wrap';

const wrapTie = (what: WrapFor, vaultId: string, keyNumber: number): Uint8Array =>
  tiedTo(what, uuidBytes(vaultId), u32(keyNumber));

/**
 * A 32 byte key locked with another. `keyNumber` is the account key's: the one
 * inside for `recovery-wrap` and `transfer-wrap`, the one that locks for
 * `id-wrap` and `previous-wrap`.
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

/** Whether what came under an id is the record that id belongs to. */
export const belongs = (idKey: Uint8Array, id: Uint8Array, sealed: Sealed): boolean =>
  sameBytes(recordId(idKey, sealed.n), id);

export const idForServer = (id: Uint8Array): string => toBase64Url(id);
