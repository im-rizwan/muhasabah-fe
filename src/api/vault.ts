import { Config } from '@/constants/config';
import { CursorAhead, type NowSaved, type VaultPage, type VaultSaved, type VaultServer } from '@/ledger/sync';
import { http } from './client';
import type { AuthResponse } from './types';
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
  /** After a restore: the way from this key down to that of the records there, `keyNumber` being the key that locks each. */
  earlierWraps?: { keyNumber: number; previousWrap: string }[];
  removalDue: string | null;
  generation: string;
  /**
   * With the account's own vault: those that stand beside it, the earliest
   * first. Someone who starts again without their key gets one at once, while
   * their earlier vault still waits to be erased. A server from before that
   * leaves it out, and has none.
   */
  beside?: VaultState[];
}
/** What a device says of a vault it makes or changes. */
export interface VaultWrite {
  vaultId: string;
  keyNumber: number;
  recoveryWrap: string;
  previousWrap: string | null;
  writeTokenHash: string;
  /** If the account has a vault, this one is to stand beside it. */
  beside?: true;
}
/** A change that is to get ready beside the vault. The password is asked for here, so everything that will count is in it. */
export interface VaultNext extends Omit<VaultWrite, 'vaultId'> {
  id: string;
  /** Someone else may have one of the person's devices. */
  signOutOthers: boolean;
}
/** Puts it in place, all in one step. For a new code alone only its id. */
export interface VaultTake {
  next: string;
  records?: number;
  /** Of what this device made ready, box for box: a slow request may have left an older one (FORMAT.md, "The check of a new key"). */
  check?: string;
  now?: string;
  after?: string;
  nowTag?: string | null;
  /** How many records the person agreed to go on without. */
  leaving?: number;
}
/** There is no vault. `erased` when one was removed on purpose, and when. */
export interface NoVault {
  erased: string | null;
}

export interface Waits {
  /** When everything will be erased, or the account deleted. */
  removalDue: string | null;
  /** `put_back`: an earlier vault takes the place of this one, with its earlier code. */
  kind?: 'vault' | 'account' | 'put_back';
  /** When the account goes to another email address. */
  emailChangeDue: string | null;
}

/** A new device, as the server sees it. */
export interface Asking {
  /** "Chrome on Windows", from a list of the server's. The device can't choose the words. */
  device: string;
  /** It is in the same network as this phone. */
  near: boolean;
  /** Its app can open a vault that stands beside the account's own. An earlier server doesn't say. */
  beside?: boolean;
}

export interface VaultApi {
  read(): Promise<VaultState | NoVault>;
  /** The first one, or one that the server lost. Never over another. */
  write(vault: VaultWrite): Promise<VaultState>;
  /** The same id again changes nothing; another takes its place. */
  begin(next: VaultNext, writeToken: string): Promise<void>;
  /** Boxes locked with the new key. */
  ready(next: string, changes: { id: string; box: string }[], writeToken: string): Promise<void>;
  take(take: VaultTake, writeToken: string): Promise<VaultState>;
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
  /** A new device's QR code was scanned: who is asking? From here on nobody else can let it in. */
  look(id: string): Promise<Asking>;
  /** Yes to it: the account key, locked for that device alone. */
  letIn(id: string, box: string, writeToken: string): Promise<void>;
  /** No to it. That device then hears so. */
  turnAway(id: string): Promise<void>;
  records(writeToken: string): VaultServer;
  /** The same requests about a vault beside the account's own. A server that doesn't have it answers for the account's. */
  at(vaultId: string): VaultApi;
  /** Everything in that one, which stood beside, is in this one now. It goes, and nobody wants this one erased any more. */
  joined(gone: { vaultId: string; writeToken: string }, writeToken: string): Promise<void>;
}

/**
 * Shows the server that this device has the key. With it, deleting the account
 * and changing its email happen at once. Without it they wait 14 days, and the
 * answer says until when.
 */
export const withKey = (writeToken: string | undefined) => (writeToken ? { headers: { 'Vault-Write-Token': writeToken } } : undefined);

async function request<T>(method: string, path: string, { data, token, headers, signedOut }: { data?: unknown; token?: string; headers?: Record<string, string>; signedOut?: true } = {}): Promise<T> {
  try {
    const answer = await http.request<{ data?: T } | undefined>({ method, url: `${BASE}${path}`, ...(signedOut ? { skipAuth: true } : null), headers: { ...headers, ...withKey(token)?.headers }, ...(data !== undefined ? { data } : null) });
    return answer.data?.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}
const isCode = (error: unknown, ...codes: string[]): error is ApiError => isApiError(error) && codes.includes(error.code);

/** No id, cursor or tag is ever part of an address: those end up in the hosting company's logs, each with its exact time. */
const requests = (one?: string): VaultApi => {
  const call = <T,>(method: string, path: string, { headers, ...rest }: Parameters<typeof request>[2] = {}): Promise<T> => request<T>(method, path, { ...rest, headers: { ...(one ? { 'Vault-Id': one } : null), ...headers } });
  return {
    read: async () => {
      try {
        return await call<VaultState>('GET', '/vault');
      } catch (error) {
        if (!isCode(error, 'VAULT_NOT_FOUND')) throw error;
        return { erased: (error.details?.lastRemovalAt as string | null | undefined) ?? null };
      }
    },
    write: (vault) => call('PUT', '/vault', { data: vault }),
    begin: async (next, token) => void (await call('POST', '/next', { data: next, token })),
    ready: async (next, changes, token) => void (await call('POST', '/next/records', { data: { next, changes }, token })),
    take: (take, token) => call('POST', '/next/take', { data: take, token }),
    remove: async (token) => (await call<{ removalDue: string } | undefined>('POST', '/vault/removal', { token })) ?? null,
    confirm: async (password) => void (await call('POST', '/confirm', { data: { password } })),
    waits: (vaultId, token) => call('GET', '/vault/removal', { token, headers: { 'Vault-Id': vaultId }, signedOut: true }),
    // The key of one beside stops only what is about that one, and only signed in: whoever knows the password can make such a key
    stop: async (vaultId, token) => void (await call('DELETE', '/vault/removal', { token, headers: { 'Vault-Id': vaultId }, ...(one ? null : { signedOut: true }) })),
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
    look: (id) => call('POST', '/arrivals/look', { data: { id } }),
    letIn: async (id, box, token) => void (await call('POST', '/arrivals/let-in', { data: { id, box }, token })),
    turnAway: async (id) => void (await call('POST', '/arrivals/turn-away', { data: { id } })),
    records: (token) => ({
      read: async (after, now) => {
        try {
          return await call<VaultPage>('GET', '/records', { headers: { 'Vault-After': after, ...(now ? { 'Vault-Now': now } : null) } });
        } catch (error) {
          throw isCode(error, 'CURSOR_AHEAD') ? new CursorAhead() : error;
        }
      },
      save: (changes, line) => call<VaultSaved>('POST', '/records', { data: { ...(line === undefined ? null : { line }), changes }, token }),
      saveNow: (now) => call<NowSaved>('PUT', '/now', { data: now, token }),
      olderNows: async () => (await call<{ copies: { keyNumber: number; box: string }[] }>('POST', '/records/older', { data: { now: true } })).copies,
    }),
    at: requests,
    joined: async (gone, token) => void (await call('POST', '/vault/joined', { data: gone, token })),
  };
};
export const vaultApi = requests();

// ── A new device, before it is signed in ─────────────────────────────────────

export type ArrivalState =
  | { state: 'waiting' | 'scanned' }
  | { state: 'ready'; box: string; vaultId: string; keyNumber: number };
/** Each request shows the claim: a random number that isn't in the QR code, so a picture of that gets nothing. */
export interface ArrivalApi {
  begin(id: string, claim: string): Promise<void>;
  /** Null when it was used or has run out. */
  collect(id: string, claim: string): Promise<ArrivalState | null>;
  /** Signs this device in. The same answer again when it is asked again. Null when it may not any more. */
  enter(id: string, claim: string): Promise<AuthResponse | null>;
  over(id: string, claim: string): Promise<void>;
}
const orNull = <T>(error: unknown): T | null => {
  if (isCode(error, 'ARRIVAL_NOT_FOUND')) return null;
  throw error;
};
export const arrivalApi: ArrivalApi = {
  // `any`: this app can name a vault, so it finds one that stands beside the account's own
  begin: async (id, claim) => void (await request('POST', '/arrivals', { data: { id, claim }, headers: { 'Vault-Id': 'any' }, signedOut: true })),
  collect: (id, claim) => request<ArrivalState>('POST', '/arrivals/collect', { data: { id, claim }, signedOut: true }).catch(orNull<ArrivalState>),
  enter: (id, claim) => request<AuthResponse>('POST', '/arrivals/enter', { data: { id, claim }, signedOut: true }).catch(orNull<AuthResponse>),
  over: async (id, claim) => void (await request('POST', '/arrivals/over', { data: { id, claim }, signedOut: true })),
};
