import { keep } from '@/ledger/here';
import type { Day } from './dates';

/**
 * The notes someone closed, by what each was about, with the day they did: a
 * closed one doesn't come back for the same thing. Only this device remembers
 * them, locked beside their records (keep.ts, `remember`). Null for one that
 * doesn't count for the day's quiet (features/today/notes.ts).
 */
export type Closed = Readonly<Record<string, Day | null>>;

/** Ids carry a day or a place, so they pile up slowly: the last ones are enough. */
const KEEP = 60;
const NONE: Closed = {};
let last: { mine: string | null; closed: Closed } = { mine: null, closed: NONE };

/** The same object for as long as nothing changed. */
function read(mine: string | null): Closed {
  if (last.mine !== mine) last = { mine, closed: mine ? ((JSON.parse(mine) as { closed?: Closed }).closed ?? NONE) : NONE };
  return last.closed;
}

export const isClosed = (id: string): boolean => id in read(keep.state.getState().mine);

export function closeNote(id: string, day: Day | null): void {
  const { [id]: _, ...others } = read(keep.state.getState().mine);
  keep.remember('closed', Object.fromEntries([...Object.entries(others), [id, day] as const].slice(-KEEP)));
}

/** Takes a closing back (Undo). */
export function openNote(id: string): void {
  const { [id]: _, ...others } = read(keep.state.getState().mine);
  keep.remember('closed', others);
}

export const useClosedNotes = (): Closed => keep.state((s) => read(s.mine));

export const __resetClosedNotesForTests = (): void => void keep.state.setState({ mine: null });
