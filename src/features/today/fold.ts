import type { ReactNode } from 'react';

/** One row of a list on Today, and whether its thing is done. */
export interface FoldItem {
  /** As the server knows it, so a row made a moment ago stays the same row. */
  id: string;
  done: boolean;
  draw: (divider: boolean) => ReactNode;
}

/** How the list was when they came to the page. */
export interface Arrival {
  done: ReadonlySet<string>;
  known: ReadonlySet<string>;
}
export const arrivalOf = (items: readonly FoldItem[]): Arrival => ({ done: new Set(items.filter((i) => i.done).map((i) => i.id)), known: new Set(items.map((i) => i.id)) });

export interface Folded {
  /** Always there. */
  first: FoldItem[];
  /** Open too, and one press away. */
  hidden: FoldItem[];
  /** Done before they came: one press away as well. */
  behind: FoldItem[];
}

/**
 * What of a list stands on the page: the first few that were open when they
 * came. A thing ticked meanwhile keeps its place, so nothing moves under a
 * finger, and one that was added is always seen. The rest is one press away.
 */
export function folded(items: readonly FoldItem[], { done, known }: Arrival, show: number): Folded {
  const front = items.filter((i) => !done.has(i.id));
  const stays = (i: FoldItem, n: number) => n < show || !known.has(i.id);
  const hidden = front.filter((i, n) => !stays(i, n));
  // "Show 1 more" would take the room of the one it hides
  const all = hidden.length <= 1;
  return { first: all ? front : front.filter(stays), hidden: all ? [] : hidden, behind: items.filter((i) => done.has(i.id)) };
}

/** A routine beside the main one, with what it has in one part of the page. */
export interface RoutineGroup {
  id: string;
  name: string;
  items: FoldItem[];
  /** Asked and still to do. */
  left: number;
  /** Asked, done or not. */
  of: number;
}

/** Which of them stand open when they come to the page: in their order, for as long as there is room, and none that is done already. */
export function opened(groups: readonly RoutineGroup[], room: number): Record<string, boolean> {
  const open: Record<string, boolean> = {};
  for (const g of groups) {
    open[g.id] = g.items.length <= room && g.items.some((i) => !i.done);
    if (open[g.id]) room -= g.items.length;
  }
  return open;
}
