import { useEffect } from 'react';
import { create } from 'zustand';
import { personalStorage, whenForgotten } from '@/services/personal';
import type { KeyValueStorage } from '@/services/kv-storage';
import { useAuthStore } from '@/store/auth';
import type { Day } from './dates';

/**
 * The notes someone closed, by what each was about, with the day they did: a
 * closed one doesn't come back for the same thing. Kept on this device, by
 * account, and never sent. Null for one that doesn't count for the day's
 * quiet (features/today/notes.ts).
 */
export type Closed = Readonly<Record<string, Day | null>>;

/** Ids carry a day or a place, so they pile up slowly: the last ones are enough. */
const KEEP = 60;
const NONE: Closed = {};
let storage: KeyValueStorage | null = null;
const store = () => (storage ??= personalStorage('notes'));
const keyOf = (userId: string) => `closed.${userId}`;

function read(userId: string): Closed {
  try {
    const kept: unknown = JSON.parse(store().getString(keyOf(userId)) ?? '{}');
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? (kept as Closed) : NONE;
  } catch {
    return NONE;
  }
}

const useKept = create<{ userId: string | null; closed: Closed }>(() => ({ userId: null, closed: NONE }));

function of(userId: string | null): Closed {
  if (!userId) return NONE;
  if (useKept.getState().userId !== userId) useKept.setState({ userId, closed: read(userId) });
  return useKept.getState().closed;
}

export const isClosed = (id: string): boolean => id in of(useAuthStore.getState().user?.id ?? null);

export function closeNote(id: string, day: Day | null): void {
  const userId = useAuthStore.getState().user?.id;
  if (!userId) return;
  const { [id]: _, ...others } = of(userId);
  const closed = Object.fromEntries([...Object.entries(others), [id, day] as const].slice(-KEEP));
  useKept.setState({ closed });
  store().set(keyOf(userId), JSON.stringify(closed));
}

export function useClosedNotes(): Closed {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const kept = useKept();
  useEffect(() => void of(userId), [userId]);
  // Theirs from the first drawing on: a closed note must not show for a moment
  return kept.userId === userId ? kept.closed : userId ? read(userId) : NONE;
}

export const __resetClosedNotesForTests = () => useKept.setState({ userId: null, closed: NONE });
whenForgotten(__resetClosedNotesForTests);
