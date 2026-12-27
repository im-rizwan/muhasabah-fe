import type { KeyValueStorage } from '@/services/kv-storage';
import { personalStorage, stillHere } from '@/services/personal';
import { useAuthStore } from '@/store/auth';

/**
 * The last copy of a list this device read from the server, so a section can
 * still log when it opens offline (review-m3 note 1; ARCHITECTURE "Reading":
 * the query cache isn't kept between launches). Used as a query's
 * `initialData`, with `initialDataUpdatedAt: 0`, so the server's list
 * replaces it as soon as the app can reach it.
 *
 * - Reference data (surahs, Quran activity types) is the same for everyone.
 * - The person's own lists (other-prayer, dhikr, fasting and charity types)
 *   are kept with their account id and only read back for that account, so
 *   on a shared phone the next person never sees them.
 *
 * Only the server's answers are kept, never an optimistic row.
 */

type Owner = 'everyone' | 'account';

interface Saved {
  owner: string | null;
  data: unknown;
}

let storage: KeyValueStorage | null = null;
function store(): KeyValueStorage {
  storage ??= personalStorage('worship-lists');
  return storage;
}

function ownerOf(owner: Owner): string | null {
  return owner === 'everyone' ? null : (useAuthStore.getState().user?.id ?? null);
}

/** The copy saved for `name`, or undefined (none, another account's, or unreadable). */
export function savedCopy<T>(name: string, owner: Owner): T | undefined {
  try {
    const raw = store().getString(name);
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as Saved;
    return saved.owner === ownerOf(owner) ? (saved.data as T) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reads from the server and keeps the answer on the device, under the account
 * that asked: a slow answer (a cold start can take a minute) that lands after
 * a sign-out, or after someone else has signed in, isn't kept (review-m3b note 5).
 */
export async function readAndKeep<T>(name: string, owner: Owner, read: () => Promise<T>): Promise<T> {
  const askedBy = ownerOf(owner);
  const same = stillHere();
  const data = await read();
  if (!same() || ownerOf(owner) !== askedBy) return data;
  try {
    const saved: Saved = { owner: askedBy, data };
    store().set(name, JSON.stringify(saved));
  } catch {
    // Only a fallback
  }
  return data;
}

/** The query options for a list kept on the device. */
export function deviceCopied<T>(name: string, owner: Owner, read: () => Promise<T>) {
  return {
    queryFn: () => readAndKeep(name, owner, read),
    initialData: () => savedCopy<T>(name, owner),
    initialDataUpdatedAt: 0,
  };
}

/** Tests only: start from an empty device. */
export function __resetDeviceCopiesForTests(): void {
  storage = null;
}
