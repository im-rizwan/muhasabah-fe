import { holdSim, kickSim, letGo, moveSim, newSim, pieceAt, planOf, PULL, stepSim, tapAt, upNext, type PieceState, type SlidePiece, type SlidePlan, type SlideSim } from '../day-slide';

const piece = (id: string, state: PieceState = 'open', prayer = false, amount = 0): SlidePiece => ({ id, name: id, prayer, state, amount, words: '', action: state === 'later' ? null : id, options: state === 'later' ? null : id });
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
    holdSim(sim, 300);
    for (let x = 0; x <= width; x += width / 14) {
      moveSim(sim, plan, x, 300);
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

describe('a finger on it', () => {
  const day = [piece('a', 'done', true, 1), piece('b'), piece('c', 'due', true), piece('d'), piece('e', 'later', true)];
  const start = () => {
    const plan = planOf(day, 320, false);
    const sim = newSim(plan, 2);
    holdSim(sim, 300);
    return { plan, sim, to: (id: string, y = 300) => moveSim(sim, plan, plan.base[plan.ids.indexOf(id)]!, y) };
  };

  it('chooses along the bar, and says so once for each piece', () => {
    const { to, sim } = start();
    expect(to('b')).toEqual({ chose: 1, pressed: -1 });
    expect(to('b').chose).toBe(-1);
    letGo(sim);
    expect(to('d')).toEqual({ chose: -1, pressed: -1 });
  });

  it('pulled up finishes what is under it, once, and not a sideways step along the way', () => {
    const { to } = start();
    to('b');
    expect(to('b', 300 - PULL + 2).pressed).toBe(-1);
    // The finger drifts as it pulls: the piece it pulls on stays the one
    expect(to('d', 300 - PULL - 2)).toEqual({ chose: -1, pressed: 1 });
    expect(to('d', 300 - PULL - 30).pressed).toBe(-1);
  });

  it('pulled down takes back what is done, and never finishes a prayer whose time hasn’t come', () => {
    const { to } = start();
    to('a');
    expect(to('a', 300 - PULL * 2).pressed).toBe(-1);
    expect(to('a', 300 + PULL * 2).pressed).toBe(0);
    const later = start();
    later.to('e');
    expect(later.to('e', 300 - PULL * 2).pressed).toBe(-1);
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
    const { plan, sim } = start();
    const was = sim.ww[1]!;
    sim.press = 1;
    settle(sim, plan);
    expect(sim.ww[1]).toBeGreaterThan(was + 8);
    fits(sim, plan);
    holdSim(sim, 300);
    expect(sim.press).toBe(-1);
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
