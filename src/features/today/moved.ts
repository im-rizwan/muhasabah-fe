import type { Day } from '@/features/shared/dates';
import { keep } from '@/ledger/here';

/**
 * Things put elsewhere on the bar, for one day only: what stands before each
 * now, in the order in which they were moved. The habit keeps its own part of
 * the day (its sheet changes that). Only this device remembers them (keep.ts,
 * `remember`), and only for the day.
 */
export type Moves = readonly { id: string; after: string | null }[];

const NONE: Moves = [];
let last: { mine: string | null; moved: { day: Day; moves: Moves } | null } = { mine: null, moved: null };

/** The same object for as long as nothing changed. */
function read(mine: string | null, day: Day): Moves {
  if (last.mine !== mine) last = { mine, moved: mine ? ((JSON.parse(mine) as { moved?: { day: Day; moves: Moves } }).moved ?? null) : null };
  return last.moved?.day === day ? last.moved.moves : NONE;
}

export const useMoves = (day: Day): Moves => keep.state((s) => read(s.mine, day));

/** Puts one behind another (or before them all), and gives back what takes that back. */
export function putAfter(day: Day, id: string, after: string | null): () => void {
  const was = read(keep.state.getState().mine, day);
  keep.remember('moved', { day, moves: [...was.filter((m) => m.id !== id), { id, after }] });
  return () => keep.remember('moved', { day, moves: was });
}

/** It has a place for every day now, so today's own is over. Gives back what brings it back. */
export function forget(day: Day, id: string): () => void {
  const was = read(keep.state.getState().mine, day);
  if (!was.some((m) => m.id === id)) return () => undefined;
  keep.remember('moved', { day, moves: was.filter((m) => m.id !== id) });
  return () => keep.remember('moved', { day, moves: was });
}

/** The pieces with each moved one where it was put. One whose neighbour is gone stands where its own part of the day has it. */
export function placed<P extends { id: string }>(pieces: readonly P[], moves: Moves, resolve: (id: string) => string = (id) => id): P[] {
  const all = [...pieces];
  for (const { id, after } of moves) {
    const from = all.findIndex((p) => p.id === resolve(id));
    if (from < 0 || (after !== null && !all.some((p) => p.id === resolve(after)))) continue;
    const [one] = all.splice(from, 1);
    all.splice(after === null ? 0 : all.findIndex((p) => p.id === resolve(after)) + 1, 0, one!);
  }
  return all;
}
