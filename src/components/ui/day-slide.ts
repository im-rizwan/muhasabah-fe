/**
 * How DaySlide moves: where each piece of the day stands, and the springs that
 * carry it there. Plain numbers and no React, run on the UI thread frame by
 * frame, so a finger is followed even while the app is busy.
 */

import { handLost, newHand, painted, PULL, SIGN, type Hand, type HandDay } from './day-hand';
import { cellAt, dayClosed, daySeen, newZoom, stepZoom, type Zoom, type ZoomPlan } from './day-zoom';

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
  /** Where a pull stops, from none of it to the whole: two for one that is done or not, none for one a pull can't do. `part` is how full it is there, 0 to 1. */
  stops: readonly { part: number; words: string }[];
  /** Which of them it is at. */
  at: number;
  /** A sweep over it picks it up: everything that is done with one press, and a prayer whose time has come. The sweep never does a prayer: it is asked about after. */
  paints: boolean;
  /** It can be put elsewhere in the day. A prayer's time is given. */
  moves: boolean;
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

/** Between two days. */
const BESIDE = 28;
/** How much of the bar's width another day has come in where letting go goes there. */
const PEEK = 0.24;

/** Held up over the thumb by this much while it is carried, so that it is seen. */
const OVER_THUMB = 60;
const CARRIED = 1.55;
/** What a hand did is shown until the day has it, and no longer than this if it never does. */
const KEEP = 1.2;

export interface SlidePlan extends HandDay {
  /** Which day this is: another one takes its place as a whole. */
  day: string;
  /** The days it can step back to; null where it can't. */
  days: ZoomPlan | null;
  /** How full each piece is at each of its stops. */
  parts: number[][];
  ids: string[];
  prayer: boolean[];
  done: boolean[];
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

export function planOf(pieces: readonly SlidePiece[], width: number, calm: boolean, { before = false, after = false, day = '', days = null as ZoomPlan | null } = {}): SlidePlan {
  const n = pieces.length;
  const lead = before ? SIGN : 0;
  const trail = after ? SIGN : 0;
  const room = width - lead - trail;
  const units = pieces.reduce((sum, p) => sum + (p.prayer ? PRAYER_UNITS : 1), 0);
  const unit = Math.min(WIDEST, room / (units + GAP_UNITS * (n - 1)));
  const w = pieces.map((p) => (p.prayer ? PRAYER_UNITS : 1) * unit);
  const gap = (room - w.reduce((a, b) => a + b, 0)) / Math.max(1, n - 1);
  let x = lead;
  const base = w.map((v) => {
    const middle = x + v / 2;
    x += v + gap;
    return middle;
  });
  return {
    day,
    days,
    ids: pieces.map((p) => p.id),
    width,
    prayer: pieces.map((p) => p.prayer),
    done: pieces.map((p) => p.state === 'done'),
    due: pieces.map((p) => p.state === 'due'),
    amount: pieces.map((p) => (p.state === 'done' ? 1 : p.amount)),
    w,
    h: pieces.map((p) => (p.prayer ? PRAYER_HEIGHT : THING_HEIGHT)),
    base,
    steps: pieces.map((p) => Math.max(0, p.stops.length - 1)),
    parts: pieces.map((p) => p.stops.map((s) => s.part)),
    at: pieces.map((p) => p.at),
    paints: pieces.map((p) => p.paints),
    moves: pieces.map((p) => p.moves),
    // Nothing of the day stands before its first prayer
    from: 1 + pieces.findIndex((p) => p.prayer && p.id !== 'last-night'),
    before,
    after,
    lead,
    trail,
    whole: n > 0 && pieces.every((p) => p.state === 'done'),
    calm,
  };
}

interface Kick {
  at: number;
  k: number;
  v: number;
}

/** A day beside the one that is there: the one that leaves as another rolls in, as it was drawn last, or the one that a finger brings in from its side. `way`: how the one in the bar lies from it. */
export type Ghost = Pick<SlideSim, 'x' | 'y' | 'ww' | 'hh' | 'left' | 'right' | 'sit' | 'fill' | 'nameX' | 'nameOn' | 'carried' | 'day'> & { way: -1 | 1; base: number[]; baseName: number[]; seen: number };

/** Everything that moves. Each spring is its place and its speed. */
export interface SlideSim {
  /** The piece that is chosen, by its place; -1 for none. */
  sel: number;
  /** The finger on it, and what it is about. */
  hand: Hand;
  /** What a hand did to a piece, 0 to 1, until the day says the same; -1 for none. */
  kept: number[];
  keptTill: number;
  running: boolean;
  /** Which run of frames is the one that draws: another that is still about to come stops. */
  loop: number;
  gone: boolean;
  /** The camera over the days. */
  zoom: Zoom;
  /** The day that is drawn, and the one that is on its way out beside it. */
  day: string;
  ghost: Ghost | null;
  /** The day a finger at an end of the bar is about, ready to come in. */
  near: Ghost | null;
  /** How far the day still is from its place, coming from the one beside it, and how fast it goes. */
  shift: number;
  shiftV: number;
  /** How much of its own things is seen: none while another day's are still on their way. */
  seen: number;
  ready: number;
  waits: boolean;
  /** Days are shown, and a finger means them. */
  days: boolean;
  /** Takes the finger from the page, or leaves it to it. */
  manager: { activate: () => void; fail: () => void } | null;
  clock: number;
  kicks: Kick[];
  fuse: number;
  mag: number[]; magV: number[];
  sit: number[]; sitV: number[];
  jump: number[]; jumpV: number[];
  fill: number[]; fillV: number[];
  /** Taken out of the row by a hand, and how much of its room it still has there. */
  out: number[]; outV: number[];
  seat: number[]; seatV: number[];
  /** The room made for it at each place among the others. */
  room: number[]; roomV: number[];
  /** Which one is out of the row, and where it was put until the day has it there. */
  carried: number;
  put: number;
  /** Each name's width as it was drawn, and how much it shows. */
  nameW: number[];
  /** The same of every day that was drawn, by the day and the piece: a day that comes in from the side has its names at once. */
  wide: Record<string, number>;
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

/** How much is seen of a day that is `away` from its place, 1 being all the way: enough to know it by while it comes, and none once it has gone. */
function standing(away: number): number {
  'worklet';
  return away >= 0.99 ? 0 : 1 - 0.55 * away;
}

/** Where everything is drawn, from where the springs are. `dt` moves the names' own fading on. */
export function drawSim(s: SlideSim, plan: SlidePlan, dt: number): void {
  'worklet';
  const n = plan.ids.length;
  const { width, prayer } = plan;
  const c = s.carried;
  const cw = c >= 0 ? plan.w[c]! : 0;
  let raw = 0;
  let seats = 0;
  for (let k = 0; k < n; k += 1) {
    s.ww[k] = plan.w[k]! * (1 + s.mag[k]!) + s.sit[k]! * (prayer[k] ? 4 : 13) * (1 - s.out[k]!);
    raw += s.ww[k]! * s.seat[k]! + cw * s.room[k]!;
    seats += s.seat[k]! + s.room[k]!;
  }
  const { z } = s.zoom;
  /** On the way to being one of its week, the day closes up as it does when it is whole, and gets as small as its place there. */
  const closed = plan.days ? dayClosed(z) : 0;
  const fuse = Math.max(s.fuse, closed);
  const room = plan.days && z !== 0 ? cellAt(z, s.zoom.at < 0 ? plan.days.shown : s.zoom.at, s.zoom.at < 0 ? plan.days.shown : s.zoom.at, width) : null;
  /** The pieces keep out of the signs' room, until the whole day is one of its week. */
  const lead = plan.lead * (1 - closed);
  const inner = width - lead - plan.trail * (1 - closed);
  let gap = (inner - raw) / Math.max(1, seats - 1);
  let scale = 1;
  if (gap < LEAST_GAP) {
    gap = LEAST_GAP;
    scale = (inner - LEAST_GAP * (seats - 1)) / raw;
  }
  const one = inner / Math.max(1, n);
  s.dotOn = 0;
  let x = lead;
  let among = 0;
  for (let k = 0; k < n; k += 1) {
    if (k !== c) {
      x += s.room[among]! * (cw * scale + gap);
      among += 1;
    }
    let w = s.ww[k]! * scale;
    let at = x;
    let h = plan.h[k]! * (1 + 0.16 * s.mag[k]!) + s.jump[k]! + s.sit[k]! * (prayer[k] ? 4 : 30) * (1 - s.out[k]!);
    x += (w + gap) * s.seat[k]!;
    if (fuse > 0.001) {
      at += (lead + one * k - at) * fuse;
      w += (one + (k < n - 1 ? SEAM : 0) - w) * fuse;
      h += ((room ? room.h : WHOLE_HEIGHT) + s.jump[k]! * (1 - closed) - h) * fuse;
    }
    if (room) {
      at = room.x + (at * room.w) / width;
      w = (w * room.w) / width;
    }
    const round = Math.min(w / 2, ROUND) * (1 - fuse);
    h = Math.max(w * (1 - fuse), h, 0);
    s.ww[k] = w;
    s.hh[k] = h;
    s.x[k] = at;
    s.y[k] = MIDDLE - h / 2 - s.jump[k]! * 0.22 * (1 - fuse);
    if (s.out[k]! > 0.001) {
      // It leaves the row for the finger, and stays whole and a little larger over the thumb
      const o = s.out[k]!;
      const big = w + (plan.w[k]! * CARRIED - w) * o;
      s.x[k] = at + (s.hand.x - big / 2 - at) * o;
      s.y[k] = s.y[k]! + (s.hand.y - OVER_THUMB - h / 2 - s.y[k]!) * o;
      s.ww[k] = big;
    }
    const end = (room ? room.round : WHOLE_ROUND) * fuse;
    s.left[k] = round + (k === 0 ? Math.min(end, h / 2) : 0);
    s.right[k] = round + (k === n - 1 ? Math.min(end, h / 2) : 0);
    s.nameX[k] = Math.max(0, Math.min(width - s.nameW[k]!, at + w / 2 - s.nameW[k]! / 2));
    if (k === s.sel && !prayer[k] && fuse < 0.5 && s.shift === 0 && s.out[k]! < 0.1) {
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
    const to = shown.indexOf(k) >= 0 ? 1 - Math.max(s.fuse, closed ? 1 : 0) : 0;
    s.nameOn[k] = plan.calm ? to : s.nameOn[k]! + (to - s.nameOn[k]!) * Math.min(1, dt * 16);
  }
  s.seen = (plan.days ? daySeen(z) : 1) * s.ready;
  // Closed up again, or not here yet: the one piece it is among the others stands for it
  if (plan.days && s.zoom.on.length) s.zoom.on[s.zoom.at < 0 ? plan.days.shown : s.zoom.at] = z === 0 && s.ready === 1 ? 0 : 1 - daySeen(z) * s.ready;
  // One day goes as the other comes
  if (s.shift !== 0) {
    for (let k = 0; k < n; k += 1) {
      s.x[k] = s.x[k]! + s.shift;
      s.nameX[k] = s.nameX[k]! + s.shift;
    }
    s.seen *= standing(Math.abs(s.shift) / (width + BESIDE));
  }
  for (const g of [s.ghost, s.near]) {
    if (!g) continue;
    const by = s.shift - g.way * (width + BESIDE);
    for (let k = 0; k < g.x.length; k += 1) {
      g.x[k] = g.base[k]! + by;
      g.nameX[k] = g.baseName[k]! + by;
    }
    g.seen = standing(Math.abs(by) / (width + BESIDE));
  }
}

/** `roll`: the day after (1) or before (-1) the one that was there. */
export function newSim(plan: SlidePlan, sel: number, old?: { sim: SlideSim; ids: readonly string[] }, roll: -1 | 0 | 1 = 0): SlideSim {
  'worklet';
  const n = plan.ids.length;
  const zeros = () => {
    const a: number[] = [];
    for (let k = 0; k < n; k += 1) a.push(0);
    return a;
  };
  const nones = () => zeros().map(() => -1);
  const sim: SlideSim = {
    sel, hand: old ? old.sim.hand : newHand(), kept: nones(), keptTill: 0, carried: -1, put: -1, running: false, loop: 0, gone: false, manager: old ? old.sim.manager : null, clock: 0, kicks: [],
    zoom: old ? old.sim.zoom : newZoom(), day: plan.day, ghost: null, near: null, shift: 0, shiftV: 0, seen: 1, ready: 1, waits: false, days: false,
    fuse: plan.whole ? 1 : 0,
    mag: zeros(), magV: zeros(), sit: zeros(), sitV: zeros(), jump: zeros(), jumpV: zeros(), fill: zeros(), fillV: zeros(), out: zeros(), outV: zeros(), seat: zeros().map(() => 1), seatV: zeros(), room: zeros(), roomV: zeros(),
    wide: old ? old.sim.wide : {}, nameW: zeros(), nameOn: zeros(), x: zeros(), y: zeros(), ww: zeros(), hh: zeros(), left: zeros(), right: zeros(), nameX: zeros(),
    dotX: 0, dotY: 0, dotOn: 0,
  };
  for (let k = 0; k < n; k += 1) {
    sim.fill[k] = plan.amount[k]!;
    sim.sit[k] = k === sel && !plan.whole ? 1 : 0;
    // A thing that was there keeps its place in every spring when another comes or goes
    const was = old ? old.ids.indexOf(plan.ids[k]!) : -1;
    if (was < 0) {
      sim.nameW[k] = sim.wide[`${plan.day} ${plan.ids[k]!}`] ?? 0;
      continue;
    }
    sim.fill[k] = old!.sim.fill[was]!;
    sim.sit[k] = old!.sim.sit[was]!;
    sim.nameW[k] = old!.sim.nameW[was]!;
    sim.nameOn[k] = old!.sim.nameOn[was]!;
    sim.mag[k] = old!.sim.mag[was]!;
    sim.out[k] = old!.sim.out[was]!;
    sim.outV[k] = old!.sim.outV[was]!;
    // Put down where there was room for it: the room is its own now
    if (sim.out[k]! > 0) sim.carried = k;
  }
  if (old) {
    const o = old.sim;
    sim.days = o.days;
    if (o.day === plan.day) {
      // Its things have come, or changed, while it was still on its way
      sim.waits = o.waits;
      sim.ready = o.ready;
      sim.shift = o.shift;
      sim.shiftV = o.shiftV;
      sim.ghost = o.ghost;
      sim.near = o.near;
    } else {
      sim.ready = sim.zoom.z > 0.02 ? 0 : 1;
    }
  }
  if (old && roll && !plan.calm && sim.zoom.z === 0) {
    const o = old.sim;
    // From where a finger had brought it, and at that speed
    sim.shift = roll * (plan.width + BESIDE) + o.shift;
    sim.shiftV = o.shiftV;
    sim.ghost = { x: o.x, y: o.y, ww: o.ww, hh: o.hh, left: o.left, right: o.right, sit: o.sit, fill: o.fill, nameX: o.nameX, nameOn: o.nameOn, carried: -1, day: o.day, way: roll, base: o.x.map((v) => v - o.shift), baseName: o.nameX.map((v) => v - o.shift), seen: 1 };
  }
  // The finger is on the same thing as before, wherever that stands now; on one that is gone it is on nothing
  const { hand } = sim;
  if (old && hand.mode !== 'none') {
    // It goes on along the day it has rolled into
    const k = roll && hand.mode === 'slide' ? (roll < 0 ? 0 : n - 1) : plan.ids.indexOf(old.ids[hand.k] ?? '');
    if (k < 0 || hand.mode === 'carry' || hand.mode === 'paint') handLost(hand);
    else hand.k = k;
  }
  drawSim(sim, plan, 1);
  return sim;
}

/** Another day as it stands, for the side of this one that it lies on. */
export function besideOf(plan: SlidePlan, wide: Record<string, number>, way: -1 | 1): Ghost {
  'worklet';
  const s = newSim(plan, -1);
  for (let k = 0; k < plan.ids.length; k += 1) s.nameW[k] = wide[`${plan.day} ${plan.ids[k]!}`] ?? 0;
  drawSim(s, plan, 1);
  return { x: s.x, y: s.y, ww: s.ww, hh: s.hh, left: s.left, right: s.right, sit: s.sit, fill: s.fill, nameX: s.nameX, nameOn: s.nameOn, carried: -1, day: plan.day, way, base: s.x.slice(), baseName: s.nameX.slice(), seen: 0 };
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

/** A piece fills with what is done of it, and with what the hand on it is about to do. */
function fillTo(s: SlideSim, plan: SlidePlan, k: number, swept: readonly number[]): number {
  'worklet';
  const { hand } = s;
  if (hand.mode === 'fill' && hand.k === k) {
    const steps = plan.steps[k]!;
    if (steps > 1) return plan.parts[k]![hand.n] ?? 0;
    const pulled = Math.max(0, Math.min(1, Math.abs(hand.pull) / PULL));
    return plan.at[k] ? (hand.pull < 0 ? 1 - pulled : 1) : hand.pull > 0 ? pulled : 0;
  }
  if (swept.indexOf(k) >= 0) return 1;
  return s.kept[k]! >= 0 ? s.kept[k]! : plan.amount[k]!;
}

/** What the hand has done stays shown until the day has it too: it never falls back in between. */
export function keepSim(s: SlideSim, k: number, amount: number): void {
  'worklet';
  s.kept[k] = amount;
  s.keptTill = s.clock + KEEP;
}

/** Put down at a place: its room stays open there until the day has it in it. */
export function putSim(s: SlideSim, place: number): void {
  'worklet';
  s.put = place;
  s.keptTill = s.clock + KEEP;
}

/** The day has changed: what it says now is what is shown. */
export function agreeSim(s: SlideSim, was: SlidePlan, plan: SlidePlan): void {
  'worklet';
  for (let k = 0; k < plan.ids.length; k += 1) if (was.amount[k] !== plan.amount[k] || was.done[k] !== plan.done[k]) s.kept[k] = -1;
}

const STEP = 0.016;
const LONGEST = 0.1;

/** Moves everything on by `dt` seconds. True while anything is still moving. */
export function stepSim(s: SlideSim, plan: SlidePlan, elapsed: number): boolean {
  'worklet';
  const n = plan.ids.length;
  const { hand } = s;
  const live = hand.mode === 'slide' || hand.mode === 'fill' || hand.mode === 'held' || hand.mode === 'paint';
  const swept = painted(hand, plan);
  if (s.keptTill && s.clock > s.keptTill) {
    s.keptTill = 0;
    s.put = -1;
    for (let k = 0; k < n; k += 1) s.kept[k] = -1;
  }
  if (hand.mode === 'carry') s.carried = hand.k;
  /** Out of the row: under the finger, or put down and waiting for the day to have it there. */
  const away = hand.mode === 'carry' || s.put >= 0;
  const place = hand.mode === 'carry' ? hand.n : s.put;
  /** A finger at an end brings the day beside in: this one makes room for it. */
  const lean = hand.mode === 'slide' ? hand.lean : 0;
  const far = Math.abs(lean);
  const shiftTo = lean ? -Math.sign(lean) * plan.width * (far < 1 ? PEEK * far : PEEK + 0.1 * (far - 1)) : 0;
  /** The piece under a finger that hasn't decided yet. */
  const press = hand.mode === 'wait' ? hand.k : -1;
  if (plan.calm) {
    s.kicks = [];
    s.fuse = plan.whole ? 1 : 0;
    for (let k = 0; k < n; k += 1) {
      s.mag[k] = 0; s.magV[k] = 0; s.jump[k] = 0; s.jumpV[k] = 0; s.sitV[k] = 0; s.fillV[k] = 0;
      s.sit[k] = (k === s.sel || k === press) && !plan.whole ? 1 : 0;
      s.fill[k] = fillTo(s, plan, k, swept);
      s.out[k] = away && k === s.carried ? 1 : 0;
      s.seat[k] = away && k === s.carried ? 0 : 1;
      s.room[k] = away && k === place ? 1 : 0;
    }
    if (!away) s.carried = -1;
    s.shift = 0;
    s.ghost = null;
    s.ready = s.waits ? 0 : 1;
    const moves = plan.days ? stepZoom(s.zoom, plan.days, 0) : false;
    drawSim(s, plan, 1);
    return moves;
  }
  const total = Math.min(LONGEST, Math.max(0.001, elapsed));
  const steps = Math.ceil(total / STEP);
  const dt = total / steps;
  let busy = hand.mode !== 'none' && hand.mode !== 'page' && hand.mode !== 'over';
  const spring = (a: number[], v: number[], k: number, to: number, stiff: number, damp: number) => {
    v[k] = v[k]! + ((to - a[k]!) * stiff - v[k]! * damp) * dt;
    a[k] = a[k]! + v[k]! * dt;
    if (Math.abs(to - a[k]!) > 0.002 || Math.abs(v[k]!) > 0.02) busy = true;
    else a[k] = to;
  };
  for (let i = 0; i < steps; i += 1) {
    s.clock += dt;
    if (plan.days && stepZoom(s.zoom, plan.days, dt)) busy = true;
    const ready = s.waits ? 0 : 1;
    if (s.ready !== ready) {
      busy = true;
      s.ready += (ready - s.ready) * Math.min(1, dt * 14);
      if (Math.abs(ready - s.ready) < 0.01) s.ready = ready;
    }
    if (s.shift !== 0 || shiftTo !== 0) {
      busy = true;
      // Close behind a finger, and softer when it goes the rest of the way by itself
      s.shiftV += ((shiftTo - s.shift) * (shiftTo ? 900 : 230) - s.shiftV * (shiftTo ? 58 : 29)) * dt;
      s.shift += s.shiftV * dt;
      if (!shiftTo && Math.abs(s.shift) < 0.4 && Math.abs(s.shiftV) < 12) {
        s.shift = s.shiftV = 0;
        s.ghost = null;
      }
    }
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
      const d = (plan.base[k]! - (hand.mode === 'fill' ? plan.base[hand.k]! : Math.max(plan.lead, Math.min(plan.width - plan.trail, hand.x)))) / Math.max(20, plan.width / 9);
      const held = live && k === hand.k;
      const lift = hand.mode === 'fill' ? Math.max(-14, Math.min(30, hand.pull * 0.3)) : hand.mode === 'held' ? 14 : 0;
      const gone = away && k === s.carried;
      spring(s.sit, s.sitV, k, (k === s.sel || k === press) && !plan.whole ? 1 : 0, 330, 25);
      spring(s.mag, s.magV, k, live ? 1.15 * Math.exp(-d * d) * (1 - 0.7 * Math.min(1, far)) : 0, live ? 420 : 240, live ? 34 : 24);
      spring(s.jump, s.jumpV, k, held ? lift : 0, 210, held ? 16 : 9.5);
      spring(s.fill, s.fillV, k, fillTo(s, plan, k, swept), 300, 26);
      spring(s.out, s.outV, k, gone ? 1 : 0, 420, 34);
      spring(s.seat, s.seatV, k, gone ? 0 : 1, 420, 41);
      spring(s.room, s.roomV, k, away && k === place ? 1 : 0, 420, 41);
    }
    // The wave runs out first, then the day closes up
    const to = plan.whole ? (s.kicks.length ? s.fuse : 1) : 0;
    if (Math.abs(to - s.fuse) > 0.001) s.fuse += (to - s.fuse) * Math.min(1, dt * 9);
    else s.fuse = to;
    if (plan.whole && s.fuse < 1) busy = true;
    if (!plan.whole && s.fuse > 0) busy = true;
  }
  if (!away && s.carried >= 0 && s.out[s.carried]! < 0.01) s.carried = -1;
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

/** What to show next: the prayer whose time it is, then what can be done now, from `after` on in the day's order, then what is still to come. */
export function upNext(pieces: readonly SlidePiece[], after?: string | null): SlidePiece | null {
  const due = pieces.find((p) => p.state === 'due');
  if (due) return due;
  const from = after ? pieces.findIndex((p) => p.id === after) : -1;
  const open = pieces.filter((p) => p.state === 'open');
  return open.find((p) => pieces.indexOf(p) > from) ?? open[0] ?? pieces.find((p) => p.state === 'later') ?? pieces.find((p) => p.state === 'missed') ?? null;
}
