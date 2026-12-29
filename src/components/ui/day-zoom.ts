/**
 * How DaySlide steps back from one day to its week, and to the weeks before
 * it: one camera over all of them. At 0 the day fills the bar. At 1 its
 * seven days stand side by side where the bar was, each closed up into
 * one piece. At 2 the weeks stand under each other. Plain numbers and no
 * React, run on the UI thread (day-slide.ts).
 */

/** The weeks that are shown, of seven days each: the last ends today. */
export const WEEKS = 5;
export const CELLS = WEEKS * 7;

export type ZoomLevel = 0 | 1 | 2;
/** before: they weren't here yet, so it isn't drawn. */
export type CellKind = 'past' | 'before';

/** The line a day and a week are centred on, as the pieces are. */
const MIDDLE = 54;
const DAY_HEIGHT = 60;
const DAY_ROUND = 20;
const WEEK_HEIGHT = 92;
const WEEK_ROUND = 14;
/** The weeks take the room of the words over the bar too, so that a finger can tell the days apart. */
export const MONTH_TOP = -74;
export const MONTH_BOTTOM = 102;
const MONTH_ROUND = 9;
const MONTH_ROOM = 6;
const GAP = 7;
/** While a week closes in, the others wait this far over and under it. */
const APART = 124;

/** Apart by so much more, or nearer by so much, is one step in or out. */
const STEP_LOG = 0.85;
/** Past the first and the last step it gives a little, and comes back. */
const GIVE = 0.14;
/** A pinch that has gone this far of a step goes the rest of the way by itself. */
const MEANT = 0.24;
/** From here on the weeks take the room of the words over the bar. */
const HIGH = 1.3;
/** A week that is still over or under its room shows only as it comes into it. */
const EDGE = 16;

export interface ZoomPlan {
  width: number;
  kinds: CellKind[];
  /** Which cell the day in the bar is. */
  shown: number;
  calm: boolean;
}

export interface Zoom {
  /** Where the camera is, how fast it goes, and which step it goes to. */
  z: number;
  v: number;
  to: ZoomLevel;
  /** The cell that opens into the bar, or closes from it. */
  at: number;
  /** The day that is chosen while days are shown: named over them. */
  sel: number;
  /** Two fingers have it: where it was when they came down. */
  held: boolean;
  from: number;
  /** The weeks have the room of the words now. */
  high: boolean;
  /** What is drawn of each day. */
  x: number[];
  y: number[];
  w: number[];
  h: number[];
  round: number[];
  on: number[];
}

export function newZoom(): Zoom {
  'worklet';
  return { z: 0, v: 0, to: 0, at: -1, sel: -1, held: false, from: 0, high: false, x: [], y: [], w: [], h: [], round: [], on: [] };
}

const mix = (a: number, b: number, t: number): number => {
  'worklet';
  return a + (b - a) * t;
};
const unit = (t: number): number => {
  'worklet';
  return Math.max(0, Math.min(1, t));
};
const soft = (t: number): number => {
  'worklet';
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** How much of the day's own pieces is seen, and how closed up they are, on the way to being one of seven. */
export const daySeen = (z: number): number => {
  'worklet';
  return 1 - soft((z - 0.45) / 0.35);
};
export const dayClosed = (z: number): number => {
  'worklet';
  return soft(z / 0.42);
};

/** Where cell `k` stands. */
export function cellAt(z: number, k: number, at: number, width: number): { x: number; y: number; w: number; h: number; round: number } {
  'worklet';
  const col = k % 7;
  const row = Math.floor(k / 7);
  const a = unit(z);
  const b = Math.max(0, Math.min(1.2, z - 1));
  const one = (width - GAP * 6) / 7;
  const w = mix(width, one, a);
  const x = mix((col - (at % 7)) * (width + GAP), col * (one + GAP), a);
  const pitch = (MONTH_BOTTOM - MONTH_TOP) / WEEKS;
  const middle = mix(MIDDLE + (row - Math.floor(at / 7)) * APART, MONTH_TOP + pitch * (row + 0.5), b);
  const h = mix(mix(DAY_HEIGHT, WEEK_HEIGHT, a), pitch - MONTH_ROOM, b);
  return { x, y: middle - h / 2, w, h, round: mix(mix(DAY_ROUND, WEEK_ROUND, a), MONTH_ROUND, unit(b)) };
}

/** Where every day is drawn. */
export function drawZoom(s: Zoom, plan: ZoomPlan): void {
  'worklet';
  const at = s.at < 0 ? plan.shown : s.at;
  const row = Math.floor(at / 7);
  const others = soft((s.z - 0.12) / 0.6);
  const weeks = soft((s.z - HIGH) / 0.45);
  for (let k = 0; k < plan.kinds.length; k += 1) {
    const c = cellAt(s.z, k, at, plan.width);
    s.x[k] = c.x;
    s.y[k] = c.y;
    s.w[k] = c.w;
    s.h[k] = c.h;
    s.round[k] = c.round;
    s.on[k] = plan.kinds[k] === 'before' ? 0 : k === at ? 1 - daySeen(s.z) : Math.floor(k / 7) === row ? others : weeks * unit(1 + Math.min(c.y - MONTH_TOP, MONTH_BOTTOM - c.y - c.h) / EDGE);
  }
}

/** The day a finger at (x, y) is on: the nearest that is drawn. -1 when none is. */
export function dayUnder(z: number, plan: ZoomPlan, at: number, x: number, y: number): number {
  'worklet';
  const row = Math.floor((at < 0 ? plan.shown : at) / 7);
  let near = -1;
  let least = Infinity;
  for (let k = 0; k < plan.kinds.length; k += 1) {
    if (plan.kinds[k] !== 'past' || (z < 1.5 && Math.floor(k / 7) !== row)) continue;
    const c = cellAt(z < 1.5 ? 1 : 2, k, at < 0 ? plan.shown : at, plan.width);
    const dx = Math.max(c.x - x, 0, x - c.x - c.w);
    const dy = Math.max(c.y - y, 0, y - c.y - c.h);
    const d = dx * dx + dy * dy;
    if (d < least) {
      least = d;
      near = k;
    }
  }
  return near;
}

/** Two fingers come down with (x, y) between them. Opening goes into the day under them. */
export function pinchStart(s: Zoom, plan: ZoomPlan, x: number, y: number): void {
  'worklet';
  s.held = true;
  s.from = s.z;
  s.v = 0;
  if (s.z > 0.9) {
    const k = dayUnder(s.z, plan, s.at, x, y);
    if (k >= 0) s.at = s.sel = k;
  } else if (s.z < 0.1) {
    s.at = s.sel = plan.shown;
  }
}

/** They are `apart` times as far from each other as they were. */
export function pinchMove(s: Zoom, apart: number): void {
  'worklet';
  const z = s.from - Math.log2(apart) / STEP_LOG;
  s.z = z < 0 ? Math.max(-GIVE, z * 0.25) : z > 2 ? Math.min(2 + GIVE, 2 + (z - 2) * 0.25) : z;
}

/** The step it goes to if the fingers go now. Not by more than it was pinched, and a small slip of two fingers is nothing. */
export function pinchLands(s: Zoom): ZoomLevel {
  'worklet';
  const from = Math.round(s.from);
  const by = s.z - from;
  const to = Math.abs(by) < MEANT ? from : by > 0 ? Math.ceil(s.z - MEANT) : Math.floor(s.z + MEANT);
  return Math.max(0, Math.min(2, to)) as ZoomLevel;
}

/** They have gone: on to the step it was meant for. */
export function pinchEnd(s: Zoom): ZoomLevel {
  'worklet';
  s.held = false;
  s.to = pinchLands(s);
  return s.to;
}

/** Whether the weeks have come up to the words, or have left them, since it was last asked. */
export function zoomTurned(s: Zoom): boolean {
  'worklet';
  const high = s.z > HIGH;
  if (high === s.high) return false;
  s.high = high;
  return true;
}

/** Goes to a step by itself; into the day at `k`, or back from it. */
export function zoomTo(s: Zoom, to: ZoomLevel, k: number): void {
  'worklet';
  s.to = to;
  s.held = false;
  // A camera that is on its way keeps the day it is about
  if (k >= 0 && (s.z < 0.1 || s.z > 0.9)) s.at = k;
  if (k >= 0) s.sel = k;
}

/** Moves the camera on by `dt` seconds. True while it still moves. */
export function stepZoom(s: Zoom, plan: ZoomPlan, dt: number): boolean {
  'worklet';
  if (!s.held) {
    if (plan.calm) {
      s.z = s.to;
      s.v = 0;
    } else {
      s.v += ((s.to - s.z) * 170 - s.v * 26) * dt;
      s.z += s.v * dt;
      if (Math.abs(s.to - s.z) < 0.001 && Math.abs(s.v) < 0.01) {
        s.z = s.to;
        s.v = 0;
      }
    }
  }
  if (s.z !== 0 || s.on.length) drawZoom(s, plan);
  return s.held || s.z !== s.to;
}
