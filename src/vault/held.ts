import type { VaultKeys } from '@/ledger/sync';
import { fromBase64, toBase64 } from './bytes';
import { idKey, recordKey, writeToken, type Cipher } from './format';

/**
 * What a device remembers of an account's vault. A phone remembers the account
 * key and makes the rest from it. A browser never has the account key for
 * longer than it takes to make the rest (FORMAT.md, "Keys"): anything it
 * stores, a harmful page could use.
 */
export interface Held<Key = unknown> {
  vaultId: string;
  /** The highest key number there ever was on this device. Nothing is locked with a lower one. */
  keyNumber: number;
  records: Key;
  ids: Key;
  /** Sent with every change, so the server knows that this device has the key. */
  token: string;
  /** The account key locked with the recovery code, as the server has it: sent again if the server loses it. */
  recoveryWrap: string;
  /** The account key before this one, locked with this one, for the same reason. */
  previousWrap?: string;
  /**
   * The vault stands beside the account's own, which waits to be erased: they
   * started again without their key. Requests name it. Gone once it has taken
   * the other's place.
   */
  beside?: true;
  /** The earlier vault was opened again, and this one stood beside it. It goes once everything it had is in this one. */
  left?: { vaultId: string; writeToken: string };
  /** Made here, and not confirmed by the server yet: it may turn out that another device was first. */
  waiting?: true;
  /** A phone's: the account key, and those of lower numbers until `sure`. The recovery code is never kept: a new one can be made. */
  account?: { key: string; before?: Record<number, string> };
  /** The keys of lower numbers, until `sure`: a restored server may still have records for them. */
  before?: Record<number, { records: Key; ids: Key }>;
  /** The write tokens of earlier numbers. They show a server that names one of them that this device is one of theirs, and open nothing. */
  earlier?: Record<number, string>;
  /** A new key that is getting ready. This one stays in use until the server has taken the other. */
  next?: Next<Key>;
  /** What this device used before, until this key has opened everything (`Door.sure`). No answer of the server's is a reason to throw a key away. */
  old?: Omit<Held<Key>, 'old' | 'before'>;
  /** When the person showed that they have the code, in ms. */
  codeKept?: number;
  /** When the code was made, or first shown. Only the device that made the key has it. */
  codeShown?: number;
  /**
   * `unseen`: a key was made at sign-up, and nobody has ever seen a code for
   * it, so losing every device loses everything. A device that came in with a
   * transfer code has it too, without `codeShown`. `shown`: they were shown one,
   * and haven't said that they have it.
   */
  code?: 'unseen' | 'shown';
  /** The lock with a code that was on its way when the answer was lost. Nobody saw that code either. */
  trying?: string;
}

export interface Next<Key = unknown> {
  /** What the server knows it by. */
  id: string;
  /** This device's own key again, for a server that names an older one; otherwise a new one. */
  held: Omit<Held<Key>, 'next' | 'before' | 'old'>;
  /** The server doesn't know of it any more. It goes once the present key has opened the vault again. */
  unused?: true;
}

export interface KeyStore<Key = unknown> {
  /** Whether this device may keep the account key: a phone, not a browser. */
  readonly keepsAccountKey: boolean;
  /** A browser's: nothing is written, and the key is gone when the tab is closed. */
  forNow?: boolean;
  load(): Promise<Held<Key> | null>;
  save(held: Held<Key>): Promise<void>;
  clear(): Promise<void>;
}

/** The two keys and the token that come from an account key. */
export async function madeFrom<Key>(cipher: Cipher<Key>, accountKey: Uint8Array): Promise<{ records: Key; ids: Key; token: string }> {
  return { records: await cipher.key(recordKey(accountKey)), ids: await cipher.macKey(idKey(accountKey)), token: toBase64(writeToken(accountKey)) };
}

export const syncKeys = <Key>(cipher: Cipher<Key>, { vaultId, keyNumber, records, ids, before }: Held<Key>): VaultKeys<Key> => ({ cipher, vaultId, keyNumber, records, ids, ...(before ? { before } : null) });

/** What a phone writes down: no key that can be made again from another. */
type Written = Omit<Held, 'records' | 'ids' | 'token' | 'before' | 'next' | 'old'> & { next?: Omit<Next, 'held'> & { held: Written }; old?: Written };

/** A phone's: one line of text in the Keychain or Keystore. */
export function phoneKeyStore<Key>(cipher: Cipher<Key>, text: { get(): Promise<string | null>; set(value: string): Promise<void>; remove(): Promise<void> }): KeyStore<Key> {
  const read = async ({ next, old, ...rest }: Written): Promise<Held<Key>> => {
    const { key, before } = rest.account!;
    const made: NonNullable<Held<Key>['before']> = {};
    for (const [number, one] of Object.entries(before ?? {})) {
      const { records, ids } = await madeFrom(cipher, fromBase64(one));
      made[Number(number)] = { records, ids };
    }
    return {
      ...rest,
      ...(await madeFrom(cipher, fromBase64(key))),
      ...(before ? { before: made } : null),
      ...(next ? { next: { ...next, held: await read(next.held) } } : null),
      ...(old ? { old: await read(old) } : null),
    };
  };
  const written = ({ records: _records, ids: _ids, token: _token, before: _before, next, old, ...rest }: Held<Key>): Written => {
    if (!rest.account) throw new Error('A phone keeps the account key');
    return { ...rest, ...(next ? { next: { ...next, held: written(next.held) } } : null), ...(old ? { old: written(old) } : null) };
  };
  return {
    keepsAccountKey: true,
    load: async () => {
      const kept = await text.get();
      return kept ? read(JSON.parse(kept) as Written) : null;
    },
    save: async (held) => {
      const line = JSON.stringify(written(held));
      await text.set(line);
      if ((await text.get()) !== line) throw new Error('The key could not be kept');
    },
    clear: text.remove,
  };
}
