import type { Part } from './reading';

/** Which pieces of the Quran are laid out, [from, to), and which of them someone sees. Only numbers: VerseList.tsx draws. */
export type Span = readonly [from: number, to: number];

export interface Look {
  span: Span;
  /** Each piece's height, in the span's order. */
  heights: readonly number[];
  /** From the first piece's top to the window's top. */
  top: number;
  window: number;
  count: number;
  /** Pieces to add at a time. */
  more: number;
  /** Room under the last piece. */
  foot: number;
}

/** Windows kept laid out beyond what is seen: fewer than this and more is added, more than that and the rest is let go. */
const NEAR = 3;
const FAR = 9;
const KEEP = 6;

/** The first and last piece in sight: all of it, or a third of the window of a longer one. Null before anything is. */
export function inSight({ span: [from], heights, top, window }: Look): readonly [number, number] | null {
  let first = -1;
  let last = -1;
  let y = -top;
  for (let i = 0; i < heights.length && y < window; i++) {
    const end = y + heights[i]!;
    if ((y >= -1 && end <= window + 1) || Math.min(end, window) - Math.max(y, 0) >= window / 3) {
      if (first < 0) first = i;
      last = i;
    }
    y = end;
  }
  return first < 0 ? null : [from + first, from + last];
}

/** Every piece that shows, and how much of it. `edge`: how far down the window can be read. */
export function partsIn({ span: [from], heights, top }: Pick<Look, 'span' | 'heights' | 'top'>, edge: number): Part[] {
  const parts: Part[] = [];
  let y = -top;
  for (let i = 0; i < heights.length && y < edge; i++) {
    const height = heights[i]!;
    if (height > 0 && y + height > 0) parts.push({ at: from + i, from: Math.max(0, -y / height), to: Math.min(1, (edge - y) / height) });
    y += height;
  }
  return parts;
}

/** Room to leave under the last piece, so that the one someone opened can stand at the top even when little follows it. */
export const footFor = (tail: number, window: number, inset: number): number => Math.max(0, Math.ceil(window - tail - inset));

/** The span to lay out next; the same one when it will do. */
export function nextSpan({ span, heights, top, window, count, more, foot }: Look): Span {
  let [from, to] = span;
  let below = heights.reduce((sum, h) => sum + h, foot) - top - window;
  if (below < NEAR * window) to = Math.min(count, to + more);
  // Not before the window is full: a list can't be moved on past its own end
  if (top < NEAR * window && below >= 0) from = Math.max(0, from - more);
  if (below > FAR * window) while (below - heights[to - span[0] - 1]! > KEEP * window) below -= heights[--to - span[0]]!;
  // Android first pulls a list back that has become too short, and only then takes away what left from above. So no more
  // goes at a time than there is below; the rest goes after it
  if (top > FAR * window) {
    let [left, gone] = [top, 0];
    for (let h = heights[0]!; left - h > KEEP * window && gone + h <= below; h = heights[from - span[0]]!) {
      left -= h;
      gone += h;
      from++;
    }
  }
  return from === span[0] && to === span[1] ? span : [from, to];
}
