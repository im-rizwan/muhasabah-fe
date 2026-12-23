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
  /** The keys before, while records locked with them are left. */
  previous?: { records: Key; ids: Key };
  /** The account key locked with the recovery code, as the server has it: sent again if the server loses it. */
  recoveryWrap: string;
  /** Made here, and not confirmed by the server yet: it may turn out that another device was first. */
  waiting?: true;
  /** A phone's: every account key it has had, by number. The recovery code is never kept: a new one can be made. */
  account?: { keys: Record<number, string> };
  /** A browser's: the vault this one takes the place of, until the server has let go of it (`Door.replace`). */
  instead?: Held<Key>;
  /** When the person showed that they have the code, in ms. */
  codeKept?: number;
  /** When the code was first shown. */
  codeShown?: number;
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

export const syncKeys = <Key>(cipher: Cipher<Key>, { vaultId, keyNumber, records, ids, previous }: Held<Key>): VaultKeys<Key> => ({ cipher, vaultId, keyNumber, records, ids, ...(previous ? { previous } : null) });

/** What a phone writes down: no key that can be made again from another. */
interface Written {
  vaultId: string;
  keyNumber: number;
  /** The number of the key before, while records locked with it are left. */
  previous?: number;
  recoveryWrap: string;
  waiting?: true;
  keys: Record<number, string>;
  codeKept?: number;
  codeShown?: number;
}

/** A phone's: one line of text in the Keychain or Keystore. */
export function phoneKeyStore<Key>(cipher: Cipher<Key>, text: { get(): Promise<string | null>; set(value: string): Promise<void>; remove(): Promise<void> }): KeyStore<Key> {
  return {
    keepsAccountKey: true,
    load: async () => {
      const kept = await text.get();
      if (!kept) return null;
      const { keys, previous, ...rest } = JSON.parse(kept) as Written;
      const from = (n: number) => madeFrom(cipher, fromBase64(keys[n]!));
      const pair = async (n: number) => {
        const { records, ids } = await from(n);
        return { records, ids };
      };
      return { ...rest, ...(await from(rest.keyNumber)), ...(previous ? { previous: await pair(previous) } : null), account: { keys } };
    },
    save: async ({ vaultId, keyNumber, previous, recoveryWrap, waiting, account, codeKept, codeShown }) => {
      if (!account?.keys[keyNumber]) throw new Error('A phone keeps the account key');
      const written: Written = { vaultId, keyNumber, recoveryWrap, keys: account.keys, ...(previous ? { previous: Math.max(...Object.keys(account.keys).map(Number).filter((n) => n < keyNumber)) } : null), ...(waiting ? { waiting } : null), ...(codeKept ? { codeKept } : null), ...(codeShown ? { codeShown } : null) };
      await text.set(JSON.stringify(written));
      if ((await text.get()) !== JSON.stringify(written)) throw new Error('The key could not be kept');
    },
    clear: text.remove,
  };
}
