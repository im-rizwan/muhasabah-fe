/**
 * How DaySlide moves: where each piece of the day stands, and the springs that
 * carry it there. Plain numbers and no React, run on the UI thread frame by
 * frame, so a finger is followed even while the app is busy.
 */

/**
 * - open: can be done. - due: a prayer whose time it is. - later: a prayer whose
 * time hasn't come. - missed: a prayer said to be not prayed; it can be made up.
 */
export type PieceState = 'open' | 'due' | 'done' | 'missed' | 'later';

export interface SlidePiece {
  id: string;
  name: string;
  /** Its name under the bar (a prayer), when the whole one is too long there. */
  short?: string;
  /** One of the five: tall, and named under the bar. */
  prayer: boolean;
  state: PieceState;
  /** How much of it is done, 0 to 1. */
  amount: number;
  /** Where it stands, in words: "Begins at 6:04 PM". */
  words: string;
  /** What its button does, said whole: "Log Asr as prayed". Null while there is nothing to do. */
  action: string | null;
  /** What a tap on the piece itself opens, said whole: "Options for Asr". Null for one that has nothing to choose yet. */
  options: string | null;
}

export const BAR_HEIGHT = 132;
/** The line the pieces are centred on. */
export const MIDDLE = 54;
export const NAMES_TOP = 110;
const NAME_HEIGHT = 18;
export const DOT = 6;
const DOT_LOWEST = 104;
const PRAYER_HEIGHT = 92;
const THING_HEIGHT = 46;
/** A prayer is this many times as wide as a thing, and the room between two is this much of a thing. */
const PRAYER_UNITS = 2.1;
const GAP_UNITS = 0.62;
const WIDEST = 19;
const LEAST_GAP = 2.5;
const ROUND = 14;
/** Everything done: the pieces close up into one bar. */
export const WHOLE_HEIGHT = 60;
export const WHOLE_ROUND = 20;
const SEAM = 1.4;

/** Sideways this far and it's a slide; up or down this far first and it's the page that is scrolled. */
export const SLIDE_FROM = 7;
export const SCROLL_FROM = 10;
/** Pulled up this far, the piece under the finger is done. The first of it does nothing, so a slide isn't a pull. */
export const PULL = 72;
const PULL_FROM = 12;

export interface SlidePlan {
  ids: string[];
  width: number;
  prayer: boolean[];
  done: boolean[];
  /** Can be finished by pulling it up. */
  ready: boolean[];
  due: boolean[];
  amount: number[];
  w: number[];
  h: number[];
  /** The middle of each piece while nothing is touched. */
  base: number[];
  whole: boolean;
  /** Reduced motion: every piece is where it ends at once. */
  calm: boolean;
}

export function planOf(pieces: readonly SlidePiece[], width: number, calm: boolean): SlidePlan {
  const n = pieces.length;
  const units = pieces.reduce((sum, p) => sum + (p.prayer ? PRAYER_UNITS : 1), 0);
  const unit = Math.min(WIDEST, width / (units + GAP_UNITS * (n - 1)));
  const w = pieces.map((p) => (p.prayer ? PRAYER_UNITS : 1) * unit);
  const gap = (width - w.reduce((a, b) => a + b, 0)) / Math.max(1, n - 1);
  let x = 0;
  const base = w.map((v) => {
    const middle = x + v / 2;
    x += v + gap;
    return middle;
  });
  return {
    ids: pieces.map((p) => p.id),
    width,
    prayer: pieces.map((p) => p.prayer),
    done: pieces.map((p) => p.state === 'done'),
    ready: pieces.map((p) => p.state === 'open' || p.state === 'due'),
    due: pieces.map((p) => p.state === 'due'),
    amount: pieces.map((p) => (p.state === 'done' ? 1 : p.amount)),
    w,
    h: pieces.map((p) => (p.prayer ? PRAYER_HEIGHT : THING_HEIGHT)),
    base,
    whole: n > 0 && pieces.every((p) => p.state === 'done'),
    calm,
  };
}

interface Kick {
  at: number;
  k: number;
  v: number;
}

/** Everything that moves. Each spring is its place and its speed. */
export interface SlideSim {
  /** The piece that is chosen, by its place; -1 for none. */
  sel: number;
  /** The piece a finger has come down on, before it slides or lifts; -1 for none. */
  press: number;
  /** A finger is sliding, at `fx` along the bar. */
  live: boolean;
  fx: number;
  /** How far the finger has pulled from where it took hold, up as positive. */
  pull: number;
  /** A pull counts again only after the finger has come back to rest: one pull finishes one thing. */
  armed: boolean;
  from: number;
  running: boolean;
  gone: boolean;
  clock: number;
  kicks: Kick[];
  fuse: number;
  mag: number[]; magV: number[];
  sit: number[]; sitV: number[];
  jump: number[]; jumpV: number[];
  fill: number[]; fillV: number[];
  /** Each name's width as it was drawn, and how much it shows. */
  nameW: number[];
  nameOn: number[];
  // What is drawn
  x: number[];
  y: number[];
  ww: number[];
  hh: number[];
  left: number[];
  right: number[];
  nameX: number[];
  dotX: number;
  dotY: number;
  dotOn: number;
}

// A worklet takes what it calls with it as it is written, so each stands under the ones it uses

/** Where everything is drawn, from where the springs are. `dt` moves the names' own fading on. */
export function drawSim(s: SlideSim, plan: SlidePlan, dt: number): void {
  'worklet';
  const n = plan.ids.length;
  const { width, prayer } = plan;
  let raw = 0;
  for (let k = 0; k < n; k += 1) {
    s.ww[k] = plan.w[k]! * (1 + s.mag[k]!) + s.sit[k]! * (prayer[k] ? 4 : 13);
    raw += s.ww[k]!;
  }
  let gap = (width - raw) / Math.max(1, n - 1);
  let scale = 1;
  if (gap < LEAST_GAP) {
    gap = LEAST_GAP;
    scale = (width - LEAST_GAP * (n - 1)) / raw;
  }
  const one = width / Math.max(1, n);
  s.dotOn = 0;
  let x = 0;
  for (let k = 0; k < n; k += 1) {
    let w = s.ww[k]! * scale;
    let at = x;
    let h = plan.h[k]! * (1 + 0.16 * s.mag[k]!) + s.jump[k]! + s.sit[k]! * (prayer[k] ? 4 : 30);
    x += w + gap;
    if (s.fuse > 0.001) {
      at += (one * k - at) * s.fuse;
      w += (one + (k < n - 1 ? SEAM : 0) - w) * s.fuse;
      h += (WHOLE_HEIGHT + s.jump[k]! - h) * s.fuse;
    }
    const round = Math.min(w / 2, ROUND) * (1 - s.fuse);
    h = Math.max(w * (1 - s.fuse), h, 0);
    s.ww[k] = w;
    s.hh[k] = h;
    s.x[k] = at;
    s.y[k] = MIDDLE - h / 2 - s.jump[k]! * 0.22 * (1 - s.fuse);
    s.left[k] = round + (k === 0 ? WHOLE_ROUND * s.fuse : 0);
    s.right[k] = round + (k === n - 1 ? WHOLE_ROUND * s.fuse : 0);
    s.nameX[k] = Math.max(0, Math.min(width - s.nameW[k]!, at + w / 2 - s.nameW[k]! / 2));
    if (k === s.sel && !prayer[k] && s.fuse < 0.5) {
      s.dotOn = 1;
      s.dotX = at + w / 2 - DOT / 2;
      s.dotY = Math.min(DOT_LOWEST, MIDDLE + h / 2 + 5);
    }
  }
  // Two names are never drawn over each other: the chosen prayer's comes first, then the one whose time it is
  const shown: number[] = [];
  const show = (k: number) => {
    if (!prayer[k] || !s.nameW[k] || shown.indexOf(k) >= 0) return;
    for (const j of shown) if (s.nameX[k]! < s.nameX[j]! + s.nameW[j]! + 4 && s.nameX[j]! < s.nameX[k]! + s.nameW[k]! + 4) return;
    shown.push(k);
  };
  if (s.sel >= 0) show(s.sel);
  for (let k = 0; k < n; k += 1) if (plan.due[k]) show(k);
  for (let k = 0; k < n; k += 1) show(k);
  for (let k = 0; k < n; k += 1) {
    const to = shown.indexOf(k) >= 0 ? 1 - s.fuse : 0;
    s.nameOn[k] = plan.calm ? to : s.nameOn[k]! + (to - s.nameOn[k]!) * Math.min(1, dt * 16);
  }
}

export function newSim(plan: SlidePlan, sel: number, old?: { sim: SlideSim; ids: readonly string[] }): SlideSim {
  'worklet';
  const n = plan.ids.length;
  const zeros = () => {
    const a: number[] = [];
    for (let k = 0; k < n; k += 1) a.push(0);
    return a;
  };
  const sim: SlideSim = {
    sel, press: -1, live: false, fx: 0, pull: 0, armed: true, from: 0, running: false, gone: false, clock: 0, kicks: [],
    fuse: plan.whole ? 1 : 0,
    mag: zeros(), magV: zeros(), sit: zeros(), sitV: zeros(), jump: zeros(), jumpV: zeros(), fill: zeros(), fillV: zeros(),
    nameW: zeros(), nameOn: zeros(), x: zeros(), y: zeros(), ww: zeros(), hh: zeros(), left: zeros(), right: zeros(), nameX: zeros(),
    dotX: 0, dotY: 0, dotOn: 0,
  };
  for (let k = 0; k < n; k += 1) {
    sim.fill[k] = plan.amount[k]!;
    sim.sit[k] = k === sel && !plan.whole ? 1 : 0;
    // A thing that was there keeps its place in every spring when another comes or goes
    const was = old ? old.ids.indexOf(plan.ids[k]!) : -1;
    if (was < 0) continue;
    sim.fill[k] = old!.sim.fill[was]!;
    sim.sit[k] = old!.sim.sit[was]!;
    sim.nameW[k] = old!.sim.nameW[was]!;
    sim.nameOn[k] = old!.sim.nameOn[was]!;
  }
  drawSim(sim, plan, 1);
  return sim;
}

/** Which piece a finger at `x` is on: the borders are halfway between two pieces. */
export function pieceAt(plan: SlidePlan, x: number): number {
  'worklet';
  const n = plan.ids.length;
  for (let k = 0; k < n - 1; k += 1) if (x < (plan.base[k]! + plan.w[k]! / 2 + plan.base[k + 1]! - plan.w[k + 1]! / 2) / 2) return k;
  return n - 1;
}

/**
 * Which piece a tap is on: the nearest as they are drawn, so what looks
 * pressed is pressed. A prayer's name under the bar is a part of it, and over
 * or under a small piece the tall one beside it can be the nearer.
 */
export function tapAt(s: SlideSim, plan: SlidePlan, x: number, y: number): number {
  'worklet';
  const off = (left: number, top: number, w: number, h: number) => {
    const dx = Math.max(left - x, 0, x - left - w);
    const dy = Math.max(top - y, 0, y - top - h);
    return dx * dx + dy * dy;
  };
  let near = -1;
  let least = Infinity;
  for (let k = 0; k < plan.ids.length; k += 1) {
    let d = off(s.x[k]!, s.y[k]!, s.ww[k]!, s.hh[k]!);
    if (plan.prayer[k] && s.nameOn[k]! > 0.5) d = Math.min(d, off(s.nameX[k]!, NAMES_TOP, s.nameW[k]!, NAME_HEIGHT));
    if (d < least) {
      least = d;
      near = k;
    }
  }
  return near;
}

/** A piece fills with what is done of it, and with the pull on it. */
function fillTo(s: SlideSim, plan: SlidePlan, k: number): number {
  'worklet';
  const held = s.live && k === s.sel;
  const pulled = held ? (Math.abs(s.pull) - PULL_FROM) / (PULL - PULL_FROM) : 0;
  if (plan.done[k]) return s.pull < 0 && pulled > 0 ? 1 - Math.min(1, pulled) : 1;
  return s.pull > 0 && pulled > 0 && plan.ready[k] ? Math.max(plan.amount[k]!, Math.min(1, pulled)) : plan.amount[k]!;
}

const STEP = 0.016;
const LONGEST = 0.1;

/** Moves everything on by `dt` seconds. True while anything is still moving. */
export function stepSim(s: SlideSim, plan: SlidePlan, elapsed: number): boolean {
  'worklet';
  const n = plan.ids.length;
  if (plan.calm) {
    s.kicks = [];
    s.fuse = plan.whole ? 1 : 0;
    for (let k = 0; k < n; k += 1) {
      s.mag[k] = 0; s.magV[k] = 0; s.jump[k] = 0; s.jumpV[k] = 0; s.sitV[k] = 0; s.fillV[k] = 0;
      s.sit[k] = (k === s.sel || k === s.press) && !plan.whole ? 1 : 0;
      s.fill[k] = fillTo(s, plan, k);
    }
    drawSim(s, plan, 1);
    return false;
  }
  const total = Math.min(LONGEST, Math.max(0.001, elapsed));
  const steps = Math.ceil(total / STEP);
  const dt = total / steps;
  let busy = s.live;
  const spring = (a: number[], v: number[], k: number, to: number, stiff: number, damp: number) => {
    v[k] = v[k]! + ((to - a[k]!) * stiff - v[k]! * damp) * dt;
    a[k] = a[k]! + v[k]! * dt;
    if (Math.abs(to - a[k]!) > 0.002 || Math.abs(v[k]!) > 0.02) busy = true;
    else a[k] = to;
  };
  for (let i = 0; i < steps; i += 1) {
    s.clock += dt;
    if (s.kicks.length) {
      busy = true;
      const wait: Kick[] = [];
      for (const kick of s.kicks) {
        if (s.clock < kick.at) wait.push(kick);
        else if (kick.k < n) s.jumpV[kick.k] = s.jumpV[kick.k]! + kick.v;
      }
      s.kicks = wait;
    }
    for (let k = 0; k < n; k += 1) {
      const d = (plan.base[k]! - s.fx) / Math.max(20, plan.width / 9);
      const held = s.live && k === s.sel;
      spring(s.sit, s.sitV, k, (k === s.sel || k === s.press) && !plan.whole ? 1 : 0, 330, 25);
      spring(s.mag, s.magV, k, s.live ? 1.15 * Math.exp(-d * d) : 0, s.live ? 420 : 240, s.live ? 34 : 24);
      spring(s.jump, s.jumpV, k, held ? Math.max(-14, Math.min(26, s.pull * 0.3)) : 0, 210, 9.5);
      spring(s.fill, s.fillV, k, fillTo(s, plan, k), 300, 26);
    }
    // The wave runs out first, then the day closes up
    const to = plan.whole ? (s.kicks.length ? s.fuse : 1) : 0;
    if (Math.abs(to - s.fuse) > 0.001) s.fuse += (to - s.fuse) * Math.min(1, dt * 9);
    else s.fuse = to;
    if (plan.whole && s.fuse < 1) busy = true;
    if (!plan.whole && s.fuse > 0) busy = true;
  }
  drawSim(s, plan, total);
  for (let k = 0; k < n; k += 1) if (s.nameOn[k]! > 0.01 && s.nameOn[k]! < 0.99) busy = true;
  return busy;
}

/** One thing was done or taken back: it leaps, and a wave runs out from it through the day. */
export function kickSim(s: SlideSim, plan: SlidePlan, k: number): void {
  'worklet';
  if (plan.calm || k < 0) return;
  if (!plan.done[k]) {
    s.jumpV[k] = s.jumpV[k]! - 260;
    return;
  }
  const n = plan.ids.length;
  const prayer = plan.prayer[k]!;
  const step = n > 12 ? 0.024 : 0.042;
  s.jumpV[k] = s.jumpV[k]! + (prayer ? 560 : 480);
  for (let j = 0; j < n; j += 1) {
    const d = Math.abs(j - k);
    s.kicks.push({ at: s.clock + d * step, k: j, v: (prayer ? 440 : 280) * Math.exp(-d / (prayer ? 4.5 : 2.6)) });
    // The last thing of the day: a second wave, as strong at its ends, before the day closes up
    if (plan.whole) s.kicks.push({ at: s.clock + 0.48 + d * step, k: j, v: 560 * Math.exp(-d / 40) });
  }
}

/** What a move of the finger did: chose the piece at `chose`, or finished (or took back) the one at `pressed`. */
export interface Moved {
  chose: number;
  pressed: number;
}

/** A finger comes down on the bar and begins to slide. */
export function holdSim(s: SlideSim, y: number): void {
  'worklet';
  s.live = true;
  s.press = -1;
  s.from = y;
  s.pull = 0;
  s.armed = true;
}

/** It moves: along the bar it chooses, up it finishes, and down it takes back. */
export function moveSim(s: SlideSim, plan: SlidePlan, x: number, y: number): Moved {
  'worklet';
  const out: Moved = { chose: -1, pressed: -1 };
  if (!s.live) return out;
  const up = s.from - y;
  // Once it pulls, the piece it pulls on stays the one
  if (Math.abs(up) < PULL_FROM) {
    s.fx = Math.max(0, Math.min(plan.width, x));
    const k = pieceAt(plan, s.fx);
    if (k !== s.sel) {
      s.sel = k;
      out.chose = k;
      s.from = y;
    }
    if (Math.abs(s.from - y) < PULL_FROM / 2) s.armed = true;
  }
  s.pull = s.armed ? s.from - y : 0;
  const k = s.sel;
  if (s.armed && k >= 0 && ((plan.ready[k] && s.pull > PULL) || (plan.done[k] && s.pull < -PULL))) {
    out.pressed = k;
    s.armed = false;
    s.pull = 0;
  }
  if (!s.armed) s.from = y;
  return out;
}

export function letGo(s: SlideSim): void {
  'worklet';
  s.live = false;
  s.pull = 0;
}

/** What to show next: the prayer whose time it is, then what can be done now, from `after` on in the day's order, then what is still to come. */
export function upNext(pieces: readonly SlidePiece[], after?: string | null): SlidePiece | null {
  const due = pieces.find((p) => p.state === 'due');
  if (due) return due;
  const from = after ? pieces.findIndex((p) => p.id === after) : -1;
  const open = pieces.filter((p) => p.state === 'open');
  return open.find((p) => pieces.indexOf(p) > from) ?? open[0] ?? pieces.find((p) => p.state === 'later') ?? pieces.find((p) => p.state === 'missed') ?? null;
}
