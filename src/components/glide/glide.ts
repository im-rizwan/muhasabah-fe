/**
 * What a finger on a row of choices means: the tab bar, a segmented control, the
 * days, a row of chips. One reader for all of them, so that they feel the same
 * and are told from a tap or from the page's scroll in one way.
 *
 * A finger comes down and nothing is decided yet. Then, whichever comes first:
 * - it lifts: a tap, which is the choice's own press and none of this
 * - it moves up or down: the page's scroll
 * - it moves sideways: it glides. Each choice it gets to is named (and felt),
 *   and the one it is on as it lifts is chosen. Off the row nothing is, and
 *   lifting there leaves everything as it was
 *
 * Plain numbers and no React, run on the UI thread.
 */

/**
 * So far before it is more than a tap. The day's bar (components/ui/day-hand.ts) waits for ten points sideways,
 * because a thumb that holds a piece there drifts. Nothing is held here, and Apple's own bar takes the same seven
 * (modules/tab-feel, `glidesFrom`).
 */
const SLIDE_FROM = 7;
const SCROLL_FROM = 10;

/** Where a choice is, in the row's own view. Without a width it can't be chosen by gliding. */
export interface GlidePlace {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GlideRules {
  /** So far beside the choices, and over or under them, and the finger is off. */
  beside: number;
  over: number;
  /** Only a finger that comes down on the chosen one glides; from any other it scrolls the row. For a row wider than the screen. */
  grip: boolean;
  /** A finger that has rested so long isn't gliding: an iPhone then shows the choice large, for whoever reads with large text. 0: however long. */
  rests: number;
}

/** Past the edge of the one it is on by this much before the next has it, so a still thumb between two never flickers. */
export const KEEPS = 4;
/** An iPhone's way back begins at the very edge of the glass. */
export const EDGE = 20;

// A worklet takes what it calls with it as it is written, so each stands under the ones it uses

export type GlideMode = 'none' | 'wait' | 'glide' | 'page';
export type GlideWord =
  /** The row takes the finger from the page, or leaves it to it. */
  | 'claim' | 'leave'
  /** It is on another choice now; -1 when it is off the row. */
  | 'pass'
  /** It lifted on this one. */
  | 'land'
  /** It lifted off the row, or was taken. */
  | 'lost';

export interface Glide {
  mode: GlideMode;
  id: number;
  x0: number;
  y0: number;
  t0: number;
  x: number;
  /** The choice it is on, or -1. */
  at: number;
  /** Everything it said since it was last asked. */
  says: { word: GlideWord; n: number }[];
}

export function newGlide(): Glide {
  'worklet';
  return { mode: 'none', id: -1, x0: 0, y0: 0, t0: 0, x: 0, at: -1, says: [] };
}

/** The choice at a point: the one it is on already, else the nearest within reach, else -1. */
export function choiceAt(places: readonly GlidePlace[], rules: GlideRules, x: number, y: number, was: number): number {
  'worklet';
  let best = -1;
  let least = Infinity;
  for (let i = 0; i < places.length; i += 1) {
    const p = places[i]!;
    if (!p.w) continue;
    const dx = Math.max(p.x - x, x - p.x - p.w, 0);
    const dy = Math.max(p.y - y, y - p.y - p.h, 0);
    if (i === was && dx <= KEEPS && dy <= KEEPS) return i;
    if (dx <= rules.beside && dy <= rules.over && dx + dy < least) {
      least = dx + dy;
      best = i;
    }
  }
  return best;
}

export function glideDown(g: Glide, id: number, x: number, y: number, t: number): void {
  'worklet';
  if (g.mode === 'none') {
    g.mode = 'wait';
    g.id = id;
    g.x0 = g.x = x;
    g.y0 = y;
    g.t0 = t;
    g.at = -1;
  } else if (g.mode === 'wait' && id !== g.id) {
    // Two fingers choose nothing
    g.mode = 'page';
    g.says.push({ word: 'leave', n: -1 });
  }
}

/** It moves. `home` is the choice that stands. */
export function glideMove(g: Glide, places: readonly GlidePlace[], rules: GlideRules, home: number, id: number, x: number, y: number, t: number): void {
  'worklet';
  if (id !== g.id || (g.mode !== 'wait' && g.mode !== 'glide')) return;
  g.x = x;
  if (g.mode === 'wait') {
    const dx = Math.abs(x - g.x0);
    const dy = Math.abs(y - g.y0);
    if (dx >= SLIDE_FROM && dx >= dy) {
      if ((rules.rests && t - g.t0 > rules.rests) || (rules.grip && choiceAt(places, rules, g.x0, g.y0, -1) !== home)) {
        g.mode = 'page';
        g.says.push({ word: 'leave', n: -1 });
        return;
      }
      g.mode = 'glide';
      g.says.push({ word: 'claim', n: -1 });
      // The one it came down on is named too, and not only the next it gets to
      g.at = choiceAt(places, rules, x, y, -1);
      g.says.push({ word: 'pass', n: g.at });
    } else if (dy >= SCROLL_FROM) {
      g.mode = 'page';
      g.says.push({ word: 'leave', n: -1 });
    }
    return;
  }
  const at = choiceAt(places, rules, x, y, g.at);
  if (at === g.at) return;
  g.at = at;
  g.says.push({ word: 'pass', n: at });
}

/** It lifts: what it shows then is what is chosen. */
export function glideUp(g: Glide, id: number): void {
  'worklet';
  if (g.mode === 'none' || id !== g.id) return;
  if (g.mode === 'glide') g.says.push(g.at >= 0 ? { word: 'land', n: g.at } : { word: 'lost', n: -1 });
  g.mode = 'none';
  g.id = -1;
}

/** The phone took it (a call, the page's scroll, the way back): nothing comes of it. */
export function glideLost(g: Glide): void {
  'worklet';
  if (g.mode === 'glide') g.says.push({ word: 'lost', n: -1 });
  g.mode = 'none';
  g.id = -1;
}

export function glideSaid(g: Glide): Glide['says'] {
  'worklet';
  const all = g.says;
  g.says = [];
  return all;
}

/** The choices of one row by the middle and the width of each, from left to right: what a thumb goes along. */
export interface GlideTrack {
  middles: number[];
  widths: number[];
}

export function trackOf(places: readonly GlidePlace[]): GlideTrack {
  const row = places.filter((p) => p.w > 0).sort((a, b) => a.x - b.x);
  return { middles: row.map((p) => p.x + p.w / 2), widths: row.map((p) => p.w) };
}

/** How much each choice draws the thumb to its middle: it goes with the finger, and still settles a little on each. */
const DRAWS = 0.6;

/** Where the thumb is for a finger at `x`: its middle and its width. It stays within the row. */
export function thumbAt({ middles, widths }: GlideTrack, x: number): [number, number] {
  'worklet';
  const last = middles.length - 1;
  if (last < 0) return [x, 0];
  if (x <= middles[0]!) return [middles[0]!, widths[0]!];
  if (x >= middles[last]!) return [middles[last]!, widths[last]!];
  let i = 0;
  while (x > middles[i + 1]!) i += 1;
  const part = (x - middles[i]!) / (middles[i + 1]! - middles[i]!);
  const t = part + (part * part * (3 - 2 * part) - part) * DRAWS;
  return [middles[i]! + (middles[i + 1]! - middles[i]!) * t, widths[i]! + (widths[i + 1]! - widths[i]!) * t];
}

/** Equal places side by side: `pad` round them and `gap` between. The first is on the right where the page reads from there. */
export function slots(count: number, width: number, height: number, pad: number, gap: number, rtl: boolean): GlidePlace[] {
  const w = (width - pad * 2 - gap * (count - 1)) / count;
  if (!(w > 0)) return [];
  return Array.from({ length: count }, (_, i) => ({ x: pad + (rtl ? count - 1 - i : i) * (w + gap), y: pad, w, h: Math.max(0, height - pad * 2) }));
}
