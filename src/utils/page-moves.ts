/**
 * When the page under a finger last moved. A finger that comes down on a page
 * which is still running on stops it, and means nothing by where it landed.
 */
let last = 0;
/** For the page's `onScroll`. */
export function pageMoves(): void {
  last = Date.now();
}
/** Whether it was still moving when the finger came down, at `t` (Date.now). */
export const pageRan = (t: number): boolean => t >= last && t - last < STILL_MS;
/** Scrolling is told of every frame or two, later on a busy phone. */
const STILL_MS = 120;
