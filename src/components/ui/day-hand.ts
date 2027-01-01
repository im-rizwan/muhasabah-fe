/**
 * What a hand on the bar means (DaySlide). One reader for every gesture, in
 * place of several that race each other: whatever a finger does, exactly one
 * thing comes of it, and it is the same on iPhone, Android and the web.
 *
 * A finger comes down and nothing is decided yet. Then, whichever comes first:
 * - it lifts: a tap, which opens the piece
 * - it moves sideways: it slides along the day
 * - it moves up or down: the page scrolls, and the bar has no part in it
 * - it stays a moment: the piece is held, and what the finger does next says why:
 *   up fills it, sideways slides after all, down takes it out of
 *   the row to put it elsewhere, and lifting opens it as a tap does
 * - a second finger comes: the day is pinched
 *
 * Slid to an end that leads to another day, that day comes in as far as the
 * finger goes, and letting go decides: far enough and it goes there, less or
 * turned back and it stays. A tap on the sign at that end goes there too.
 *
 * Nothing is done until the finger lifts: what it shows then is what is done,
 * and going back undoes it. Plain numbers and no React, run on the UI thread.
 */

/**
 * Sideways this far and it slides; up or down this far first and it is the
 * page's. A thumb rolls and drifts while it presses: an iPhone forgives about
 * ten points in its own taps and long presses, so nothing here asks for less.
 */
export const SLIDE_FROM = 10;
export const SCROLL_FROM = 10;
/** On the glass this long without going anywhere, and it is held. */
export const HOLD_MS = 350;
/** Going somewhere: this much in the last part of that time. */
const GOES = 4;
const GOES_MS = 110;
/** A short press that slipped sideways by less than this is still a tap. */
export const TAP_FAR = 14;
const TAP_MS = 260;
/** And for this many frames: after one in which the phone was busy, what the finger did meanwhile is heard first. Counted in frames and not in time, so that it holds on a slow phone too. */
const HOLD_FRAMES = 3;
/** From held, this far up or down says which way it is. */
export const TURN_FROM = 12;
/** It takes further to be a slide after all, for a thumb begins with a bend. Up to so much along for its way up or down it is a pull, from so much on a slide, and what lies between them waits until it is one or the other. */
const ALONG_FROM = 22;
const PULL_SLANT = 1.1;
const SLIDE_SLANT = 1.7;
/** This much nearer to another piece before it is on that one: a thumb trembles. */
const NEARER = 3;
/** While sliding, a pull is this far up or down, and this much more than it went along meanwhile: a thumb's own arc is flatter. */
export const PULL_FROM = 16;
const PULLS = 1.3;
/** Looked at anew after so much along. */
const SIDE = 9;
/** Pulled this far, one that is only done or not is done; an amount goes through this much for the whole of it. */
export const PULL = 64;
export const FILL_TRAVEL = 128;
const NOTCH_LEAST = 11;
const NOTCH_MOST = 40;
/** Carried this far off the bar, it is put back. */
export const OFF = 110;
/** What changed in the last moment before it lifts was the lifting. */
const LIFT_MS = 70;
/** The room at an end of the bar that leads to another day, for its sign. The pieces keep out of it, so a finger that is there means the other day. */
export const SIGN = 16;
/** The other day begins to come so far inside that room's edge, and letting go goes there from so far inside the bar's end. That is 25 from the edge of the glass: a thumb gets there, also in a case. */
const LEAN_FROM = 2;
export const GO_AT = 5;
/** It has to come back by this much of the way before letting go means staying again. */
const GO_BACK = 0.7;
const LEAN_MOST = 2.4;
/** From so far away the other day is made ready. */
const TOWARD = 64;

// A worklet takes what it calls with it as it is written, so each stands under the ones it uses

export type HandMode = 'none' | 'wait' | 'page' | 'slide' | 'held' | 'fill' | 'carry' | 'pinch' | 'over';

/** What the bar has to say of each piece for a hand to know what it can do there. */
export interface HandDay {
  /** Where the bar ends. */
  width: number;
  /** How many steps up fill it; 1 for one that is only done or not, 0 for one that can't be filled by hand. */
  steps: number[];
  /** Which step it stands at. */
  at: number[];
  /** It can be taken out of the row. */
  moves: boolean[];
  /** The first place in the row something can be put: after the first prayer. */
  from: number;
  /** There is a day before, and one after; and how much room their signs have. */
  before: boolean;
  after: boolean;
  lead: number;
  trail: number;
  /** Days are shown, and not one day's things: a finger can go along them and into one, and there is nothing to hold. */
  quiet?: boolean;
}

export type HandWord =
  /** The bar takes the finger from the page, or leaves it to it. */
  | 'claim' | 'leave'
  /** It is on another piece now. */
  | 'choose'
  /** The piece is held. */
  | 'held'
  /** Another step, another place: to be felt. `n` is which. */
  | 'step' | 'place'
  /** What came of it, once the finger lifts. `n` is the step it was filled to, or its new place among the others. */
  | 'open' | 'fill' | 'move'
  /** Go to the day before (-1) or after (1); and the same from a tap on its sign. */
  | 'roll' | 'sign'
  /** How near the day beside is, before (-) or after (+): 1 made ready, 2 it shows, 3 letting go goes there. 0 when it isn't meant any more. */
  | 'beside'
  /** Two fingers: how far apart they are now, beside how far they were; and that they have gone. */
  | 'pinch' | 'pinched'
  /** The finger has gone, or was taken: whatever was shown for it is over. */
  | 'rest';

export interface HandSays {
  word: HandWord;
  k: number;
  n: number;
}

export interface Hand {
  mode: HandMode;
  /** The finger that came first, and the second one of a pinch. */
  id: number;
  id2: number;
  /** Where and when it came down. */
  x0: number;
  y0: number;
  t0: number;
  x: number;
  y: number;
  /** Where it came to rest, and when. */
  rx: number;
  ry: number;
  rt: number;
  /** Frames since then. */
  frames: number;
  /** What it came down on, and how far from there it has been. */
  k0: number;
  far: number;
  /** The second one's place. */
  x2: number;
  y2: number;
  apart: number;
  /** Where a pull is measured from. */
  ax: number;
  ay: number;
  /** The piece it is on; the one it took hold of. */
  k: number;
  /** fill: the step shown, and how far it is pulled; carry: the place. */
  n: number;
  /** The same, before it last changed, and when it did. */
  was: number;
  changed: number;
  pull: number;
  /** Too far off: lifting now does nothing. */
  off: boolean;
  /** How far the day beside has come: at 1 (after) or -1 (before) letting go goes there. */
  lean: number;
  /** What `beside` said last. */
  near: number;
  /** It came down at this end, which means nothing until it goes on outwards. */
  shut: boolean;
  /** It came down on a sign. */
  sign: -1 | 0 | 1;
  /** Everything it said since it was last asked. */
  says: HandSays[];
}

export function newHand(): Hand {
  'worklet';
  return { mode: 'none', id: -1, id2: -1, x0: 0, y0: 0, t0: 0, x: 0, y: 0, rx: 0, ry: 0, rt: 0, frames: 0, k0: -1, far: 0, x2: 0, y2: 0, apart: 0, ax: 0, ay: 0, k: -1, n: 0, was: 0, changed: 0, pull: 0, off: false, lean: 0, near: 0, shut: true, sign: 0, says: [] };
}

function say(h: Hand, word: HandWord, k = h.k, n = 0): void {
  'worklet';
  h.says.push({ word, k, n });
}

/** How far one step up is: twelve steps are close together, two or three are not far apart. */
export function notchOf(steps: number): number {
  'worklet';
  return steps <= 1 ? PULL : Math.max(NOTCH_LEAST, Math.min(NOTCH_MOST, FILL_TRAVEL / steps));
}

function set(h: Hand, n: number, t: number): boolean {
  'worklet';
  if (n === h.n) return false;
  h.was = h.n;
  h.changed = t;
  h.n = n;
  return true;
}

/** A finger comes down on the piece at `k`. */
export function handDown(h: Hand, id: number, k: number, x: number, y: number, t: number, sign: -1 | 0 | 1 = 0): void {
  'worklet';
  if (h.mode === 'none') {
    h.mode = 'wait';
    h.id = id;
    h.id2 = -1;
    h.x0 = h.x = h.rx = h.ax = x;
    h.y0 = h.y = h.ry = h.ay = y;
    h.t0 = h.rt = t;
    h.frames = 0;
    h.k = h.k0 = sign ? -1 : k;
    h.far = 0;
    h.pull = 0;
    h.off = false;
    h.lean = h.near = 0;
    h.shut = true;
    h.sign = sign;
    return;
  }
  // A second finger pinches as long as the first has done nothing that lifting would do; a palm on the bar is nothing
  if (h.id2 >= 0 || id === h.id || (h.mode !== 'wait' && h.mode !== 'slide' && h.mode !== 'held')) return;
  if (h.mode === 'wait') say(h, 'claim');
  h.mode = 'pinch';
  h.lean = h.near = 0;
  h.id2 = id;
  h.x2 = x;
  h.y2 = y;
  h.apart = Math.max(24, Math.hypot(h.x - x, h.y - y));
}

function startFill(h: Hand, day: HandDay, ax: number, ay: number, t: number): void {
  'worklet';
  h.mode = 'fill';
  h.ax = ax;
  h.ay = ay;
  h.n = h.was = day.at[h.k] ?? 0;
  h.changed = t;
}

/** Which step a pull of `up` from the step it stands at comes to. */
function stepAt(h: Hand, day: HandDay, up: number): number {
  'worklet';
  const steps = day.steps[h.k] ?? 0;
  const from = day.at[h.k] ?? 0;
  if (steps < 1) return from;
  const notch = notchOf(steps);
  // One that is only done or not is there once it is pulled the whole way
  if (steps === 1) return up >= PULL ? 1 : up <= -PULL ? 0 : h.n !== from && Math.abs(up) > PULL - 8 ? h.n : from;
  const way = Math.sign(up) * Math.max(0, Math.abs(up) - PULL_FROM / 2);
  const exact = from + way / notch;
  // It has to be well past the middle between two steps to leave the one it is on, so a still thumb never flickers
  const n = Math.abs(exact - h.n) > 0.62 ? Math.round(exact) : h.n;
  return Math.max(0, Math.min(steps, n));
}

/** The place in the row, among the others, that a finger at `x` is over. `middles` are where the pieces stand. */
function placeAt(h: Hand, day: HandDay, middles: readonly number[], x: number): number {
  'worklet';
  let n = 0;
  for (let k = 0; k < middles.length; k += 1) if (k !== h.k && middles[k]! < x) n += 1;
  return Math.max(day.from, n);
}

/** It moves. `at` is the piece it would be on, sliding; `middles` where they all stand. */
export function handMove(h: Hand, day: HandDay, id: number, x: number, y: number, t: number, at: number, middles: readonly number[]): void {
  'worklet';
  if (h.mode === 'pinch') {
    if (id === h.id) { h.x = x; h.y = y; }
    else if (id === h.id2) { h.x2 = x; h.y2 = y; }
    else return;
    say(h, 'pinch', -1, Math.max(24, Math.hypot(h.x - h.x2, h.y - h.y2)) / h.apart);
    return;
  }
  if (id !== h.id || h.mode === 'none' || h.mode === 'page' || h.mode === 'over') return;
  h.x = x;
  h.y = y;
  const dx = x - h.x0;
  const dy = y - h.y0;
  h.far = Math.max(h.far, Math.hypot(dx, dy));

  if (h.mode === 'wait') {
    if (Math.abs(dx) >= SLIDE_FROM && Math.abs(dx) >= Math.abs(dy)) {
      h.mode = 'slide';
      h.ax = x;
      h.ay = y;
      say(h, 'claim');
      // The one it came down on is named too, and not only the next it gets to
      h.k = at;
      say(h, 'choose');
    } else if (Math.abs(dy) >= SCROLL_FROM) {
      h.mode = 'page';
      say(h, 'leave');
      return;
    } else {
      if (Math.max(Math.abs(x - h.rx), Math.abs(y - h.ry)) > GOES) {
        h.rx = x;
        h.ry = y;
        h.rt = t;
      }
      return;
    }
  }

  if (h.mode === 'slide') {
    // More up or down than sideways is a pull on the piece it began on; the rest is the slide's
    const side = Math.abs(x - h.ax);
    if (side > SIDE && side * PULLS >= Math.abs(y - h.ay)) {
      h.ax = x;
      h.ay = y;
    }
    const up = h.ay - y;
    if (Math.abs(up) >= PULL_FROM && !h.lean && h.k >= 0) {
      const ready = up > 0 ? (day.at[h.k] ?? 0) < (day.steps[h.k] ?? 0) : (day.at[h.k] ?? 0) > 0;
      if (ready) {
        startFill(h, day, h.ax, h.ay, t);
      } else {
        h.ay = y;
      }
    }
  }
  if (h.mode === 'slide') {
    const nearer = day.quiet || h.k < 0 || Math.abs(x - middles[at]!) + NEARER < Math.abs(x - middles[h.k]!);
    if (at !== h.k && nearer && Math.abs(y - h.ay) < Math.max(PULL_FROM / 2, Math.abs(x - h.ax) * PULLS)) {
      h.k = at;
      h.ax = x;
      h.ay = y;
      say(h, 'choose');
    }
    // Which end it is at, and how far into it. One that came down there means it once it goes on outwards
    const way = day.before && x < day.lead + LEAN_FROM ? -1 : day.after && x > day.width - day.trail - LEAN_FROM ? 1 : 0;
    const room = (way < 0 ? day.lead : day.trail) + LEAN_FROM;
    if (!way) h.shut = false;
    else if ((h.x0 - x) * -way >= SLIDE_FROM) h.shut = false;
    h.lean = way && !h.shut ? way * Math.min(LEAN_MOST, (room - (way < 0 ? x : day.width - x)) / (room - GO_AT)) : 0;
    const far = Math.abs(h.lean);
    const go = far >= 1 || (Math.abs(h.near) === 3 && far >= GO_BACK);
    const toward = day.before && x < day.lead + TOWARD ? -1 : day.after && x > day.width - day.trail - TOWARD ? 1 : 0;
    const near = h.lean ? way * (go ? 3 : far >= 0.3 ? 2 : 1) : toward;
    if (near !== h.near) {
      h.near = near;
      say(h, 'beside', -1, near);
    }
    return;
  }

  if (h.mode === 'held') {
    const slant = Math.abs(dx) / Math.max(1, Math.abs(dy));
    const along = slant >= SLIDE_SLANT;
    if (along ? Math.abs(dx) < ALONG_FROM : Math.abs(dy) < TURN_FROM || slant > PULL_SLANT) return;
    if (along) {
      h.mode = 'slide';
      h.ax = x;
      h.ay = y;
      h.k = at;
      say(h, 'choose');
    } else if (dy < 0 || !day.moves[h.k]) {
      if ((day.steps[h.k] ?? 0) < 1) return;
      startFill(h, day, h.x0, h.y0, t);
    } else {
      h.mode = 'carry';
      h.n = h.was = h.k;
      h.changed = t;
      say(h, 'place', h.k, h.n);
    }
  }

  if (h.mode === 'fill') {
    h.pull = h.ay - y;
    if (set(h, stepAt(h, day, h.pull), t)) say(h, 'step', h.k, h.n);
    // Back where it was and on sideways: it slides again
    if (h.n === (day.at[h.k] ?? 0) && Math.abs(h.pull) < TURN_FROM && Math.abs(x - h.ax) > ALONG_FROM) {
      h.mode = 'slide';
      h.pull = 0;
      h.ax = x;
      h.ay = y;
    }
    return;
  }

  if (h.mode === 'carry') {
    // It hangs under the row, so it is only off when it is well below or over it
    h.off = dy > OFF + 40 || dy < -OFF;
    const n = h.off ? h.k : placeAt(h, day, middles, x);
    if (set(h, n, t)) say(h, 'place', h.k, n);
  }
}

/** Whether a finger at `x` is on the sign of a day beside. */
export function signAt(day: HandDay, x: number): -1 | 0 | 1 {
  'worklet';
  return day.before && x < day.lead - 3 ? -1 : day.after && x > day.width - day.trail + 3 ? 1 : 0;
}

/** Time passes with the finger down. True while there is something to wait for. */
export function handTick(h: Hand, day: HandDay, t: number): boolean {
  'worklet';
  if (h.mode === 'wait') {
    if (day.quiet || h.sign) return false;
    h.frames += 1;
    if (t - h.t0 < HOLD_MS || t - h.rt < GOES_MS || h.frames < HOLD_FRAMES) return true;
    h.mode = 'held';
    // What it does next is measured from where it rests, not from where it came down
    h.x0 = h.x;
    h.y0 = h.y;
    say(h, 'claim');
    say(h, 'held');
    return false;
  }
  return false;
}

function rest(h: Hand): void {
  'worklet';
  if (h.mode !== 'none' && h.mode !== 'page') say(h, 'rest');
  h.mode = 'none';
  h.id = h.id2 = -1;
  h.pull = 0;
  h.lean = h.near = 0;
  h.sign = 0;
  h.off = false;
}

/** The finger lifts: what stands is done. */
export function handUp(h: Hand, day: HandDay, id: number, t: number): void {
  'worklet';
  const { mode } = h;
  if (mode === 'none') return;
  if (mode === 'pinch') {
    if (id !== h.id && id !== h.id2) return;
    say(h, 'pinched', -1);
    // The other one is still down, and means nothing any more
    h.mode = 'over';
    h.id = id === h.id ? h.id2 : h.id;
    h.id2 = -1;
    return;
  }
  if (id !== h.id) return;
  // The skin rolls as it leaves the glass: a step that only came then wasn't meant
  if (mode === 'fill' && t - h.changed < LIFT_MS && Math.abs(h.n - h.was) === 1 && (day.steps[h.k] ?? 0) > 1) {
    h.n = h.was;
    say(h, 'step', h.k, h.n);
  }
  if (mode === 'wait' && h.sign) say(h, 'sign', -1, h.sign);
  // Held, and gone somewhere without it being clear where: it isn't a tap any more
  else if (mode === 'wait' || (mode === 'held' && Math.hypot(h.x - h.x0, h.y - h.y0) < TURN_FROM)) say(h, 'open');
  else if (mode === 'slide' && h.far < TAP_FAR && t - h.t0 < TAP_MS && !h.lean) say(h, h.sign ? 'sign' : 'open', h.sign ? -1 : h.k0, h.sign);
  else if (mode === 'slide' && Math.abs(h.near) === 3) say(h, 'roll', h.k, h.near > 0 ? 1 : -1);
  else if (mode === 'fill' && h.n !== (day.at[h.k] ?? 0)) say(h, 'fill', h.k, h.n);
  else if (mode === 'carry' && !h.off && h.n !== h.k) say(h, 'move', h.k, h.n);
  rest(h);
}

/** The phone took the finger (a call, the page's scroll, the way back): nothing comes of it. */
export function handLost(h: Hand): void {
  'worklet';
  if (h.mode === 'pinch') say(h, 'pinched', -1);
  rest(h);
}

/** What it said since the last time, once. */
export function heard(h: Hand): HandSays[] {
  'worklet';
  const all = h.says;
  h.says = [];
  return all;
}
