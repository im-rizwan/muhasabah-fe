import { useEffect } from 'react';
import { create } from 'zustand';
import type { Day } from '@/features/shared/dates';
import { personalStorage, whenForgotten } from '@/services/personal';
import type { KeyValueStorage } from '@/services/kv-storage';
import { useAuthStore } from '@/store/auth';

/**
 * Things put elsewhere on the bar, for one day only: what stands before each
 * now, in the order in which they were moved. The habit keeps its own part of
 * the day (its sheet changes that). Kept on this device, by account, and gone
 * with the day.
 */
export type Moves = readonly { id: string; after: string | null }[];
interface Moved {
  day: Day;
  moves: Moves;
}

const NONE: Moves = [];
let storage: KeyValueStorage | null = null;
const store = () => (storage ??= personalStorage('day'));
const keyOf = (userId: string) => `moved.${userId}`;

function read(userId: string): Moved | null {
  try {
    const kept = JSON.parse(store().getString(keyOf(userId)) ?? 'null') as Moved | null;
    return kept && typeof kept.day === 'string' && Array.isArray(kept.moves) ? kept : null;
  } catch {
    return null;
  }
}

const useKept = create<{ userId: string | null; moved: Moved | null }>(() => ({ userId: null, moved: null }));

/** The day's moves, and how to change them: `put` gives back how to take that back. */
export function useMoves(day: Day): { moves: Moves; put: (id: string, after: string | null) => () => void } {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const kept = useKept();
  useEffect(() => {
    if (userId && useKept.getState().userId !== userId) useKept.setState({ userId, moved: read(userId) });
  }, [userId]);
  const { moved } = kept.userId === userId ? kept : { moved: userId ? read(userId) : null };
  const moves = moved?.day === day ? moved.moves : NONE;
  const set = (next: Moves) => {
    if (!userId) return;
    const now = { day, moves: next };
    useKept.setState({ userId, moved: now });
    store().set(keyOf(userId), JSON.stringify(now));
  };
  return {
    moves,
    put: (id, after) => {
      set([...moves.filter((m) => m.id !== id), { id, after }]);
      return () => set(moves);
    },
  };
}

/** The pieces with each moved one where it was put. One whose neighbour is gone stands where its own part of the day has it. */
export function placed<P extends { id: string }>(pieces: readonly P[], moves: Moves, resolve: (id: string) => string = (id) => id): P[] {
  const all = [...pieces];
  for (const { id, after } of moves) {
    const from = all.findIndex((p) => p.id === resolve(id));
    const beside = after === null ? -1 : all.findIndex((p) => p.id === resolve(after));
    if (from < 0 || (after !== null && beside < 0)) continue;
    const [one] = all.splice(from, 1);
    all.splice(after === null ? 0 : all.findIndex((p) => p.id === resolve(after)) + 1, 0, one!);
  }
  return all;
}

whenForgotten(() => useKept.setState({ userId: null, moved: null }));
