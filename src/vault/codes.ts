import { sha256 } from '@noble/hashes/sha2';

import { joined, utf8 } from './bytes';
import { derived } from './format';

/**
 * The two codes a person types: the recovery code, kept on paper, and the
 * transfer code, shown on one device and typed on another within ten minutes.
 * Both are random and too long to guess, so neither needs a slow method.
 *
 * Letters that look like a digit aren't used (no I, L, O or U), and typing one
 * is read as the digit it looks like. The last characters catch a mistake in
 * typing before anything is tried with the code.
 */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const RECOVERY = { bytes: 16, characters: 26, check: 2, label: 'muhasabah/v1/recovery-check' } as const;
/** 100 bits: twelve bytes and the first half of a thirteenth. */
const TRANSFER = { bytes: 13, characters: 20, check: 1, label: 'muhasabah/v1/transfer-check' } as const;
type Kind = typeof RECOVERY | typeof TRANSFER;

/** The first `count` groups of five bits, as characters. Bits past the end are zeros. */
function spelled(bytes: Uint8Array, count: number): string {
  let text = '';
  for (let i = 0; i < count; i++) {
    const bit = i * 5;
    const pair = ((bytes[bit >> 3] ?? 0) << 8) | (bytes[(bit >> 3) + 1] ?? 0);
    text += LETTERS[(pair >> (11 - (bit & 7))) & 31];
  }
  return text;
}

const checkOf = (kind: Kind, bytes: Uint8Array): string =>
  spelled(sha256(joined(utf8(kind.label), bytes)), kind.check);

function written(kind: Kind, bytes: Uint8Array): string {
  if (bytes.length !== kind.bytes) throw new RangeError(`This code is made from ${kind.bytes} bytes`);
  return (spelled(bytes, kind.characters) + checkOf(kind, bytes)).replace(/(.{4})(?=.)/g, '$1-');
}

/** The other way round. The bits left over have to be zeros, which `spelled` again shows. */
function unspelled(text: string, bytes: Uint8Array): Uint8Array {
  for (let i = 0; i < text.length; i++) {
    const value = LETTERS.indexOf(text[i]);
    for (let b = 0; b < 5; b++) {
      const bit = i * 5 + b;
      if (value & (16 >> b) && bit >> 3 < bytes.length) bytes[bit >> 3] |= 128 >> (bit & 7);
    }
  }
  return bytes;
}

/** What was typed, without the spaces and dashes, in capitals. */
const cleaned = (typed: string): string =>
  typed.toUpperCase().replace(/[\s\-–—]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');

export type Typed = { ok: true; bytes: Uint8Array } | { ok: false; why: 'short' | 'long' | 'character' | 'mistake' };

function read(kind: Kind, typed: string): Typed {
  const text = cleaned(typed);
  if ([...text].some((letter) => !LETTERS.includes(letter))) return { ok: false, why: 'character' };
  const length = kind.characters + kind.check;
  if (text.length !== length) return { ok: false, why: text.length < length ? 'short' : 'long' };

  const bytes = unspelled(text.slice(0, kind.characters), new Uint8Array(kind.bytes));
  // Written again, it has to be the same: that covers the check and the bits left over.
  return written(kind, bytes).replace(/-/g, '') === text ? { ok: true, bytes } : { ok: false, why: 'mistake' };
}

/** From 16 random bytes: seven groups of four. */
export const recoveryCode = (random: Uint8Array): string => written(RECOVERY, random);
export const readRecoveryCode = (typed: string): Typed => read(RECOVERY, typed);
/** Tied to the vault, as the transfer's are: a guess against one vault is no guess against another. */
export const recoveryKey = (bytes: Uint8Array, vaultId: string): Uint8Array => derived(bytes, `recovery/${vaultId.toLowerCase()}`);

/** From 13 random bytes, of which the last four bits aren't used. */
export function transferCode(random: Uint8Array): string {
  return written(TRANSFER, transferBytes(random));
}
export function transferBytes(random: Uint8Array): Uint8Array {
  const bytes = random.slice(0, TRANSFER.bytes);
  bytes[TRANSFER.bytes - 1] &= 0xf0;
  return bytes;
}
export const readTransferCode = (typed: string): Typed => read(TRANSFER, typed);
/** Where the server keeps it, and what locks it. Neither gives away the other. */
export const transferId = (bytes: Uint8Array, vaultId: string): Uint8Array => derived(bytes, `transfer-id/${vaultId.toLowerCase()}`, 16);
export const transferKey = (bytes: Uint8Array, vaultId: string): Uint8Array => derived(bytes, `transfer-box/${vaultId.toLowerCase()}`);

/**
 * What a new device shows as a QR code: a public key made for this one time
 * (`scan.ts`). It isn't a link, so a phone's own camera can't open anything
 * with it, and it is made of the letters that a QR code holds most tightly.
 */
const SCAN = { mark: 'MUHASABAH', format: 1, characters: 52 } as const;
export const scanText = (publicKey: Uint8Array): string => {
  if (publicKey.length !== 32) throw new RangeError('A public key is 32 bytes');
  return `${SCAN.mark}${SCAN.format}:${spelled(publicKey, SCAN.characters)}`;
};
/** `other`: not one of ours. `newer`: made by a newer app than this one. */
export function readScan(text: string): { ok: true; publicKey: Uint8Array } | { ok: false; why: 'other' | 'newer' } {
  const [, format, letters] = /^MUHASABAH(\d{1,4}):([0-9A-Z]+)$/.exec(text) ?? [];
  if (!format || !letters) return { ok: false, why: 'other' };
  if (Number(format) > SCAN.format) return { ok: false, why: 'newer' };
  if (letters.length !== SCAN.characters || [...letters].some((letter) => !LETTERS.includes(letter))) return { ok: false, why: 'other' };
  const publicKey = unspelled(letters, new Uint8Array(32));
  return scanText(publicKey) === text ? { ok: true, publicKey } : { ok: false, why: 'other' };
}
