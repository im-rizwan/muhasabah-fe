import { handDown, handLost, handMove, heard } from '../day-hand';
import { keepSim, kickSim, newSim, pieceAt, planOf, stepSim, tapAt, upNext, type PieceState, type SlidePiece, type SlidePlan, type SlideSim } from '../day-slide';
import { zoomTo } from '../day-zoom';

const piece = (id: string, state: PieceState = 'open', prayer = false, amount = 0): SlidePiece => ({ id, name: id, prayer, state, amount, words: '', action: state === 'later' ? null : id, options: state === 'later' ? null : id, stops: state === 'later' ? [] : [{ part: 0, words: '' }, { part: 1, words: '' }], at: state === 'done' ? 1 : 0, paints: !prayer && state === 'open', moves: !prayer });
/** A finger sliding along the bar. */
const slideTo = (sim: SlideSim, plan: SlidePlan, x: number) => {
  if (sim.hand.mode === 'none') handDown(sim.hand, 1, pieceAt(plan, x), x < 20 ? x + 20 : x - 20, 54, 0);
  handMove(sim.hand, plan, 1, x, 54, 10, pieceAt(plan, x), plan.base);
  for (const { word, k } of heard(sim.hand)) if (word === 'choose') sim.sel = k;
};
/** A day of `n` pieces, its five prayers spread through it. */
const dayOf = (n: number, state: (k: number) => PieceState = () => 'open') => Array.from({ length: n }, (_, k) => piece(`p${k}`, state(k), k % Math.ceil(n / 5) === 0));
const settle = (sim: SlideSim, plan: SlidePlan, seconds = 6) => {
  for (let t = 0; t < seconds; t += 1 / 60) if (!stepSim(sim, plan, 1 / 60)) return t;
  return Infinity;
};
/** No piece over another, and none past the ends. */
function fits(sim: SlideSim, plan: SlidePlan) {
  plan.ids.forEach((_, k) => {
    expect(sim.ww[k]).toBeGreaterThan(1.5);
    expect(sim.x[k]).toBeGreaterThanOrEqual(-0.01);
    expect(sim.x[k]! + sim.ww[k]!).toBeLessThanOrEqual(plan.width + 0.01);
    if (k) expect(sim.x[k]! - sim.x[k - 1]! - sim.ww[k - 1]!).toBeGreaterThan(1);
  });
}

describe('where the pieces stand', () => {
  it.each([[5, 320], [11, 350], [26, 320], [40, 320], [12, 640]])('%i of them fit a bar of %i, still and under a finger anywhere on it', (n, width) => {
    const plan = planOf(dayOf(n), width, false);
    const sim = newSim(plan, 0);
    fits(sim, plan);
    for (let x = 0; x <= width; x += width / 14) {
      slideTo(sim, plan, x);
      for (let i = 0; i < 12; i += 1) stepSim(sim, plan, 1 / 60);
      fits(sim, plan);
    }
  });

  it('every one can be reached by sliding along, in order', () => {
    const plan = planOf(dayOf(26), 320, false);
    const seen = new Set<number>();
    for (let x = 0; x <= 320; x += 0.5) seen.add(pieceAt(plan, x));
    expect([...seen]).toEqual(plan.ids.map((_, k) => k));
  });

  it('two names are never drawn over each other, and the chosen prayer’s always shows', () => {
    // Four prayers side by side at the end of a long morning
    const pieces = [piece('Fajr', 'done', true), ...dayOf(20).map((p) => ({ ...p, prayer: false })), ...['Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((n) => piece(n, 'later', true))];
    const plan = planOf(pieces, 320, true);
    const sim = newSim(plan, 23);
    plan.ids.forEach((_, k) => { if (plan.prayer[k]) sim.nameW[k] = 46; });
    stepSim(sim, plan, 1 / 60);
    const on = plan.ids.map((_, k) => k).filter((k) => sim.nameOn[k]! > 0);
    expect(on).toContain(23);
    on.forEach((k, i) => i && expect(sim.nameX[k]! - sim.nameX[on[i - 1]!]!).toBeGreaterThanOrEqual(46));
  });
});

describe('what a hand does to it', () => {
  const day = () => [piece('Fajr', 'done', true, 1), ...['a', 'b', 'c', 'd'].map((id) => piece(id)), piece('Dhuhr', 'due', true), piece('e')];
  const grown = (k: number, to: Partial<SlidePiece>) => day().map((p, i) => (i === k ? { ...p, ...to } : p));

  it('shows what lifting would do, and keeps it until the day says the same', () => {
    const plan = planOf(grown(2, { stops: [0, 0.25, 0.5, 0.75, 1].map((part) => ({ part, words: '' })), at: 1, amount: 0.25 }), 320, false);
    const sim = newSim(plan, 2);
    Object.assign(sim.hand, { mode: 'fill', k: 2, n: 3, pull: 40 });
    settle(sim, plan, 1);
    expect(sim.fill[2]).toBeCloseTo(0.75);
    handLost(sim.hand);
    keepSim(sim, 2, 0.75);
    settle(sim, plan, 0.8);
    expect(sim.fill[2]).toBeCloseTo(0.75);
    // It was never written: it doesn't go on showing what isn't so
    settle(sim, plan, 3);
    expect(sim.fill[2]).toBeCloseTo(0.25);
  });

  it('a sweep fills what it has gone over, and lets go of it on the way back', () => {
    const plan = planOf(day(), 320, false);
    const sim = newSim(plan, 2);
    Object.assign(sim.hand, { mode: 'paint', k: 1, n: 6 });
    settle(sim, plan, 1);
    // The prayer in between stays as it is
    expect(sim.fill.map(Math.round)).toEqual([1, 1, 1, 1, 1, 0, 1]);
    sim.hand.n = 2;
    settle(sim, plan, 1);
    expect(sim.fill.map(Math.round)).toEqual([1, 1, 1, 0, 0, 0, 0]);
  });

  it('a carried one leaves the row for the thumb, and the others make room where it would stand', () => {
    const plan = planOf(day(), 320, false);
    const sim = newSim(plan, 2);
    Object.assign(sim.hand, { mode: 'carry', k: 2, n: 5, x: 250, y: 140 });
    settle(sim, plan, 1);
    expect(sim.x[2]! + sim.ww[2]! / 2).toBeCloseTo(250, 0);
    expect(sim.y[2]! + sim.hh[2]!).toBeLessThan(140);
    const row = [0, 1, 3, 4, 5, 6];
    row.forEach((k, i) => i && expect(sim.x[k]! - sim.x[row[i - 1]!]! - sim.ww[row[i - 1]!]!).toBeGreaterThan(1));
    // Its room is between Dhuhr and what comes after it
    expect(sim.x[6]! - sim.x[5]! - sim.ww[5]!).toBeGreaterThan(plan.w[2]!);
    expect(sim.x[6]! + sim.ww[6]!).toBeLessThanOrEqual(320.01);
  });
});

describe('a tap', () => {
  const pieces = [piece('Fajr', 'done', true, 1), piece('b'), piece('c'), piece('Dhuhr', 'due', true), piece('d'), piece('Asr', 'later', true)];
  const start = (sel = 3) => {
    const plan = planOf(pieces, 320, false);
    const sim = newSim(plan, sel);
    plan.ids.forEach((_, k) => { if (plan.prayer[k]) sim.nameW[k] = 40; });
    settle(sim, plan);
    return { plan, sim, middle: (k: number) => sim.x[k]! + sim.ww[k]! / 2 };
  };

  it('is on the piece it looks to be on, wherever that one was drawn', () => {
    for (const n of [11, 26]) {
      const plan = planOf(dayOf(n), 320, false);
      const sim = newSim(plan, 4);
      settle(sim, plan);
      plan.ids.forEach((_, k) => expect(tapAt(sim, plan, sim.x[k]! + sim.ww[k]! / 2, 54)).toBe(k));
    }
  });

  it('is on a prayer by its name, and off either end on the last one there', () => {
    const { plan, sim, middle } = start();
    expect(tapAt(sim, plan, sim.nameX[3]! + 1, 118)).toBe(3);
    expect(tapAt(sim, plan, middle(1), 34)).toBe(1);
    // Off either end is the last one there
    expect(tapAt(sim, plan, -20, 54)).toBe(0);
    expect(tapAt(sim, plan, 400, 54)).toBe(5);
  });

  it('on a full day, high up beside a prayer it is the prayer, and level with a small piece it is that one', () => {
    const plan = planOf(dayOf(26), 320, false);
    const sim = newSim(plan, 20);
    settle(sim, plan);
    expect([plan.prayer[6], plan.prayer[7]]).toEqual([true, false]);
    expect(tapAt(sim, plan, sim.x[7]!, 10)).toBe(6);
    expect(tapAt(sim, plan, sim.x[7]!, 54)).toBe(7);
  });

  it('grows the piece while the finger is down, and a slide lets go of it', () => {
    const { plan, sim, middle } = start();
    const was = sim.ww[1]!;
    handDown(sim.hand, 1, 1, middle(1), 54, 0);
    settle(sim, plan, 0.6);
    expect(sim.ww[1]).toBeGreaterThan(was + 8);
    fits(sim, plan);
    handLost(sim.hand);
    settle(sim, plan);
    expect(sim.ww[1]).toBeCloseTo(was, 1);
  });
});

describe('how it moves', () => {
  it('comes to rest within a moment, so the phone can rest too', () => {
    const plan = planOf(dayOf(20, (k) => (k < 6 ? 'done' : 'open')), 340, false);
    const sim = newSim(plan, 7);
    kickSim(sim, plan, 5);
    expect(settle(sim, plan)).toBeLessThan(2.5);
    expect(sim.jump.every((v) => Math.abs(v) < 0.01)).toBe(true);
  });

  it('a slow phone that skips frames sees the same end, and nothing flies off', () => {
    const plan = planOf(dayOf(11, (k) => (k < 4 ? 'done' : 'open')), 340, false);
    const sim = newSim(plan, 5);
    kickSim(sim, plan, 3);
    for (let i = 0; i < 60; i += 1) {
      stepSim(sim, plan, 0.12);
      for (const h of sim.hh) expect(h).toBeLessThan(170);
    }
    expect(sim.fill.map(Math.round)).toEqual(plan.amount);
  });

  it('closes up into one bar once everything is done, after its waves, and opens again when one is taken back', () => {
    const done = planOf(dayOf(8, () => 'done'), 340, false);
    const sim = newSim(planOf(dayOf(8, (k) => (k < 7 ? 'done' : 'open')), 340, false), 7);
    kickSim(sim, done, 7);
    for (let i = 0; i < 24; i += 1) stepSim(sim, done, 1 / 60);
    expect(sim.fuse).toBe(0);
    settle(sim, done);
    expect(sim.fuse).toBe(1);
    expect(sim.x[1]).toBeCloseTo(340 / 8);
    expect(new Set(sim.hh.map(Math.round))).toEqual(new Set([60]));
    const back = planOf(dayOf(8, (k) => (k < 7 ? 'done' : 'open')), 340, false);
    settle(sim, back);
    expect(sim.fuse).toBe(0);
    fits(sim, back);
  });

  it('under reduced motion everything is where it ends at once', () => {
    const plan = planOf(dayOf(8, () => 'done'), 340, true);
    const sim = newSim(planOf(dayOf(8, (k) => (k < 7 ? 'done' : 'open')), 340, true), 7);
    kickSim(sim, plan, 7);
    expect(stepSim(sim, plan, 1 / 60)).toBe(false);
    expect(sim.fuse).toBe(1);
    expect(sim.kicks).toEqual([]);
  });

  it('a thing that comes or goes leaves the others as they were', () => {
    const plan = planOf([piece('a', 'done'), piece('b')], 340, false);
    const sim = newSim(plan, 1);
    sim.fill[1] = 0.5;
    const next = planOf([piece('new'), piece('a', 'done'), piece('b')], 340, false);
    expect(newSim(next, 2, { sim, ids: plan.ids }).fill).toEqual([0, 1, 0.5]);
  });
});

describe('what comes next', () => {
  it('is the prayer whose time it is, then the next open thing from there on, then what is left', () => {
    const next = (...states: PieceState[]) => (after?: string) => upNext(states.map((s, k) => piece(`${k}`, s)), after)?.id;
    expect(next('open', 'done', 'due', 'open')('1')).toBe('2');
    expect(next('open', 'done', 'open', 'later')('1')).toBe('2');
    expect(next('open', 'done', 'done', 'later')('1')).toBe('0');
    expect(next('done', 'missed', 'later')('0')).toBe('2');
    expect(next('done', 'missed')('0')).toBe('1');
    expect(next('done')()).toBeUndefined();
  });
});

describe('another day', () => {
  const kinds = Array.from({ length: 35 }, (_, k): 'past' | 'ahead' => (k > 30 ? 'ahead' : 'past'));
  const on = (day: string, n: number, shown = 30) => planOf(dayOf(n), 340, false, { day, days: { width: 340, kinds, shown, calm: false } });
  const frames = (sim: SlideSim, plan: SlidePlan, each: () => void) => {
    for (let i = 0; i < 300; i += 1) {
      const busy = stepSim(sim, plan, 0.016);
      each();
      if (!busy) return i;
    }
    throw new Error('it never comes to rest');
  };

  it('rolls in as the one before it leaves: nothing jumps, and both end where they should', () => {
    const today = on('2026-12-14', 14);
    const sim = newSim(today, 3);
    frames(sim, today, () => undefined);
    const before = { x: [...sim.x], h: [...sim.hh] };
    const yesterday = on('2026-12-13', 11, 29);
    const next = newSim(yesterday, 2, { sim, ids: [] }, -1);
    // The first that is drawn of the day that goes is what was there last
    expect(next.ghost!.x.map((x) => Math.round(x))).toEqual(before.x.map((x) => Math.round(x)));
    expect(next.x[0]!).toBeLessThan(-300);
    let was = { ghost: next.ghost!.x[0]!, x: next.x[0]! };
    frames(next, yesterday, () => {
      const ghost = next.ghost?.x[0] ?? was.ghost;
      expect(Math.abs(ghost - was.ghost)).toBeLessThan(60);
      expect(Math.abs(next.x[0]! - was.x)).toBeLessThan(60);
      was = { ghost, x: next.x[0]! };
    });
    expect(next.ghost).toBeNull();
    expect(next.x[0]!).toBeCloseTo(0, 0);
  });

  it('its things come late: it goes on rolling with them', () => {
    const today = on('2026-12-14', 14);
    const sim = newSim(today, 3);
    const empty = on('2026-12-13', 0, 29);
    const rolling = newSim(empty, -1, { sim, ids: [] }, -1);
    for (let i = 0; i < 6; i += 1) stepSim(rolling, empty, 0.016);
    const there = on('2026-12-13', 11, 29);
    const come = newSim(there, 0, { sim: rolling, ids: [] });
    expect(come.shift).toBe(rolling.shift);
    expect(come.ghost).toBe(rolling.ghost);
    frames(come, there, () => undefined);
    expect(come.x[0]!).toBeCloseTo(0, 0);
  });

  it('steps back into its place in the week, a little with every frame, and comes out of it again', () => {
    const plan = on('2026-12-14', 14);
    const sim = newSim(plan, 3);
    frames(sim, plan, () => undefined);
    for (const to of [1, 2, 0] as const) {
      zoomTo(sim.zoom, to, 30);
      let was = sim.x.map((x, k) => [x, sim.ww[k]!, sim.y[k]!, sim.hh[k]!]);
      frames(sim, plan, () => {
        const now = sim.x.map((x, k) => [x, sim.ww[k]!, sim.y[k]!, sim.hh[k]!]);
        if (sim.seen > 0.05) for (const [k, v] of now.entries()) for (const [i, a] of v.entries()) expect(Math.abs(a! - was[k]![i]!)).toBeLessThan(48);
        was = now;
      });
      expect(sim.seen).toBe(to === 0 ? 1 : 0);
      expect(sim.zoom.on[30]).toBeCloseTo(to === 0 ? 0 : 1);
    }
    expect(sim.x.every((x, k) => x >= -0.5 && x + sim.ww[k]! <= 340.5)).toBe(true);
  });
});
