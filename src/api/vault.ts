import { Config } from '@/constants/config';
import { CursorAhead, type NowSaved, type VaultPage, type VaultSaved, type VaultServer } from '@/ledger/sync';
import { http } from './client';
import { type ApiError, isApiError, toApiError } from './errors';

/**
 * The requests about the vault: the locked copy of everything a person keeps.
 * The server can't read any of it (routines-goals/ENCRYPTION.md). What may be
 * in one of these requests is listed in `vault/__tests__/leaks.test.ts`.
 */
const BASE = Config.apiUrl.replace(/\/v1\/?$/, '/v2');

/** What the server keeps of a vault besides its records: keys, each locked with another. */
export interface VaultState {
  vaultId: string;
  /** Goes up with every change of these. */
  version: number;
  keyNumber: number;
  recoveryWrap: string;
  previousWrap: string | null;
  removalDue: string | null;
  generation: string;
}
export interface VaultWrite {
  /** The version it changes, or null for the first. */
  replaces: number | null;
  vaultId: string;
  keyNumber: number;
  recoveryWrap: string;
  previousWrap: string | null;
  writeTokenHash: string;
  /** At the end of a key change: how many records nobody could open, and will be gone. */
  leaving?: number;
}
/** There is no vault. `erased` when one was removed on purpose, and when. */
export interface NoVault {
  erased: string | null;
}

export interface Waits {
  /** When everything will be erased, or the account deleted. */
  removalDue: string | null;
  kind?: 'vault' | 'account';
  /** When the account goes to another email address. */
  emailChangeDue: string | null;
}

export interface VaultApi {
  read(): Promise<VaultState | NoVault>;
  write(vault: VaultWrite, writeToken?: string): Promise<VaultState>;
  /** Erases everything: at once with the token, after 14 days without. Null when it was at once. */
  remove(writeToken?: string): Promise<{ removalDue: string } | null>;
  /** The password, given again: needed within five minutes before a new key or code, a code for another device, and erasing. */
  confirm(password: string): Promise<void>;
  /** What someone asked for that waits, because they didn't have the key. Also for a device that is signed out. */
  waits(vaultId: string, writeToken: string): Promise<Waits>;
  /** Stops all of it. */
  stop(vaultId: string, writeToken: string): Promise<void>;
  leave(id: string, box: string, writeToken: string): Promise<{ expiresAt: string }>;
  /** Null when the code is unknown, used or too old. */
  collect(id: string): Promise<string | null>;
  collected(id: string): Promise<void>;
  records(writeToken: string): VaultServer;
}

async function call<T>(method: string, path: string, { data, token, headers, signedOut }: { data?: unknown; token?: string; headers?: Record<string, string>; signedOut?: true } = {}): Promise<T> {
  try {
    const answer = await http.request<{ data?: T } | undefined>({ method, url: `${BASE}${path}`, ...(signedOut ? { skipAuth: true } : null), headers: { ...headers, ...(token ? { 'Vault-Write-Token': token } : null) }, ...(data !== undefined ? { data } : null) });
    return answer.data?.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}
const isCode = (error: unknown, ...codes: string[]): error is ApiError => isApiError(error) && codes.includes(error.code);

/** No id, cursor or tag is ever part of an address: those end up in the hosting company's logs, each with its exact time. */
export const vaultApi: VaultApi = {
  read: async () => {
    try {
      return await call<VaultState>('GET', '/vault');
    } catch (error) {
      if (!isCode(error, 'VAULT_NOT_FOUND')) throw error;
      return { erased: (error.details?.lastRemovalAt as string | null | undefined) ?? null };
    }
  },
  write: (vault, token) => call('PUT', '/vault', { data: vault, token }),
  remove: async (token) => (await call<{ removalDue: string } | undefined>('POST', '/vault/removal', { token })) ?? null,
  confirm: async (password) => void (await call('POST', '/confirm', { data: { password } })),
  waits: (vaultId, token) => call('GET', '/vault/removal', { token, headers: { 'Vault-Id': vaultId }, signedOut: true }),
  stop: async (vaultId, token) => void (await call('DELETE', '/vault/removal', { token, headers: { 'Vault-Id': vaultId }, signedOut: true })),
  leave: (id, box, token) => call('POST', '/transfers', { data: { id, box }, token }),
  collect: async (id) => {
    try {
      return (await call<{ box: string }>('POST', '/transfers/collect', { data: { id } })).box;
    } catch (error) {
      if (isCode(error, 'TRANSFER_NOT_FOUND')) return null;
      throw error;
    }
  },
  collected: (id) => call('POST', '/transfers/done', { data: { id } }),
  records: (token) => ({
    read: async (after, now) => {
      try {
        return await call<VaultPage>('GET', '/records', { headers: { 'Vault-After': after, ...(now ? { 'Vault-Now': now } : null) } });
      } catch (error) {
        throw isCode(error, 'CURSOR_AHEAD') ? new CursorAhead() : error;
      }
    },
    save: (changes) => call<VaultSaved>('POST', '/records', { data: { changes }, token }),
    saveNow: (now) => call<NowSaved>('PUT', '/now', { data: now, token }),
  }),
};
