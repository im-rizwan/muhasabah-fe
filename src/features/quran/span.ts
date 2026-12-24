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
}

/** Pieces to begin with, and to add at a time. */
export const FIRST = 8;
const MORE = 12;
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

/** The span to lay out next; the same one when it will do. */
export function nextSpan({ span, heights, top, window, count }: Look): Span {
  let [from, to] = span;
  const below = heights.reduce((sum, h) => sum + h, 0) - top - window;
  if (below < NEAR * window) to = Math.min(count, to + MORE);
  if (top < NEAR * window) from = Math.max(0, from - MORE);
  if (top > FAR * window) for (let left = top - heights[from - span[0]]!; left > KEEP * window; left -= heights[from - span[0]]!) from++;
  if (below > FAR * window) for (let left = below - heights[to - span[0] - 1]!; left > KEEP * window; left -= heights[to - span[0] - 1]!) to--;
  return from === span[0] && to === span[1] ? span : [from, to];
}
