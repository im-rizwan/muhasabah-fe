/**
 * The sums behind a list whose rows can be dragged (DragList). Plain numbers
 * and no React, run on the UI thread.
 */

// A worklet takes what it calls with it as it is written, so each stands under the ones it uses

export type Tall = Record<string, number>;

/** How far from the top of the list a row stands. */
export function topOf(order: readonly string[], tall: Tall, key: string): number {
  'worklet';
  let y = 0;
  for (const k of order) {
    if (k === key) return y;
    y += tall[k] ?? 0;
  }
  return y;
}

export function wholeOf(order: readonly string[], tall: Tall): number {
  'worklet';
  let y = 0;
  for (const k of order) y += tall[k] ?? 0;
  return y;
}

/**
 * The order with a carried row put where it is nearest to standing. Rows are
 * not all as tall as each other, and by the nearest place each change comes
 * when the carried one covers half of what it passes, up and down alike.
 */
export function orderWith(order: readonly string[], tall: Tall, key: string, top: number): string[] {
  'worklet';
  const others = order.filter((k) => k !== key);
  let best = 0;
  let least = Math.abs(top);
  let y = 0;
  for (let n = 1; n <= others.length; n += 1) {
    y += tall[others[n - 1]!] ?? 0;
    const off = Math.abs(top - y);
    if (off < least) {
      least = off;
      best = n;
    }
  }
  return [...others.slice(0, best), key, ...others.slice(best)];
}

/** This near an end of what is seen of the page, and it goes on by itself: slowly at first, faster the nearer. */
export const EDGE = 84;
const SLOWEST = 90;
const FASTEST = 900;

/** Points a second; below zero is up. `top` and `foot` are the ends of what is seen, `y` is the finger. */
export function edgeSpeed(y: number, top: number, foot: number): number {
  'worklet';
  // On a very short screen the two would meet
  const edge = Math.min(EDGE, (foot - top) / 4);
  if (edge <= 0) return 0;
  const up = top + edge - y;
  const down = y - (foot - edge);
  const far = Math.min(1, Math.max(up, down) / edge);
  if (far <= 0) return 0;
  const speed = SLOWEST + (FASTEST - SLOWEST) * far * far;
  return up > down ? -speed : speed;
}
