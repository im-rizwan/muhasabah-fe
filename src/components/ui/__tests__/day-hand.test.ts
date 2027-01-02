import { FILL_TRAVEL, GO_AT, handDown, handLost, handMove, handTick, handUp, heard, HOLD_MS, newHand, notchOf, PULL, SIGN, signAt, TAP_FAR, type Hand, type HandSays } from '../day-hand';
import { newSim, pieceAt, planOf, tapAt, type PieceState, type SlidePiece, type SlidePlan } from '../day-slide';

const stops = (n: number) => Array.from({ length: n ? n + 1 : 0 }, (_, k) => ({ part: k / n, words: `${k} of ${n}` }));
const piece = (id: string, over: Partial<SlidePiece> = {}): SlidePiece => ({ id, name: id, prayer: false, state: 'open', amount: 0, words: '', action: id, options: id, stops: stops(1), at: 0, moves: true, ...over });
const prayer = (id: string, state: PieceState) => piece(id, { prayer: true, state, stops: stops(state === 'later' ? 0 : 1), at: state === 'done' ? 1 : 0, moves: false });
const DAY = [prayer('Fajr', 'done'), piece('adhkar', { state: 'done', at: 1, moves: false }), piece('walk'), piece('water', { stops: stops(8), at: 2 }), prayer('Dhuhr', 'open'), piece('read', { stops: stops(5) }), piece('call'), prayer('Asr', 'due'), piece('gym'), piece('istighfar', { stops: stops(12) }), prayer('Maghrib', 'later'), piece('sleep'), prayer('Isha', 'later')];
/** As many as a very full day has. */
const FULL = [...DAY.slice(0, 7), ...Array.from({ length: 8 }, (_, i) => piece(`more${i}`)), ...DAY.slice(7)];
const WIDTH = 350;

/** The same numbers every time, spread as a hand's are. */
function chance(seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  return { next, in: (a: number, b: number) => a + (b - a) * next(), shake: (by: number) => (next() + next() + next() - 1.5) * (by / 1.5) };
}

type Point = [x: number, y: number, t: number];
/** One finger along the points, with frames between them, and everything that came of it. */
function finger(plan: SlidePlan, points: Point[], { from = 1000 } = {}): HandSays[] {
  const h = newHand();
  const sim = newSim(plan, 4);
  const said: HandSays[] = [];
  const [x0, y0] = points[0]!;
  handDown(h, 7, tapAt(sim, plan, x0, y0), x0, y0, from);
  let t = 0;
  for (const [x, y, at] of points.slice(1)) {
    for (; t < at; t += 8) handTick(h, plan, from + t);
    handMove(h, plan, 7, x, y, from + at, pieceAt(plan, x), plan.base);
    said.push(...heard(h));
    if (h.mode === 'page') return said;
  }
  handUp(h, plan, 7, from + points.at(-1)![2]);
  return [...said, ...heard(h)].filter((s) => s.word !== 'rest');
}
/** Time goes by with the finger where it is. */
const passes = (h: Hand, to: number, from = 0) => {
  for (let t = from; t <= to; t += 16) handTick(h, plan, t);
};
const DOES = ['open', 'fill', 'move'];
const did = (said: HandSays[]) => said.filter((s) => DOES.includes(s.word));
const words = (said: HandSays[]) => [...new Set(said.map((s) => s.word))];

const plan = planOf(DAY, WIDTH, false);
const full = planOf(FULL, WIDTH, false);
const x = (id: string, p = plan) => p.base[p.ids.indexOf(id)]!;
const k = (id: string, p = plan) => p.ids.indexOf(id);
/** Down at a place, held, then on through the others. */
const held = (at: [number, number], ...then: [number, number][]): Point[] => {
  const all: Point[] = [[...at, 0], [...at, HOLD_MS + 20]];
  let [px, py] = at;
  let t = HOLD_MS + 20;
  for (const [tx, ty] of then) {
    const n = Math.max(2, Math.round(Math.hypot(tx - px, ty - py) / 5));
    for (let i = 1; i <= n; i += 1) all.push([px + ((tx - px) * i) / n, py + ((ty - py) * i) / n, (t += 9)]);
    [px, py] = [tx, ty];
    t += 90;
    all.push([px, py, t]);
  }
  return all;
};

describe('what a finger means', () => {
  it('lifting opens the piece, soon or late', () => {
    expect(finger(plan, [[x('walk'), 54, 0], [x('walk') + 2, 55, 60]])).toEqual([{ word: 'open', k: k('walk'), n: 0 }]);
    expect(finger(plan, held([x('walk'), 54])).map((s) => s.word)).toEqual(['claim', 'held', 'open']);
  });

  it('is held on a slow phone too, and not by one long frame', () => {
    const at = (times: number[]) => {
      const h = newHand();
      handDown(h, 7, k('water'), x('water'), 54, 0);
      for (const t of times) handTick(h, plan, t);
      return h.mode;
    };
    // Every frame takes 150 ms
    expect(at([150, 300])).toBe('wait');
    expect(at([150, 300, 450])).toBe('held');
    // The phone stood still for half a second: what the finger did in it is heard first
    expect(at([500])).toBe('wait');
    expect(at([500, 516, 532])).toBe('held');
  });

  it('sideways slides, and up or down first is the page’s', () => {
    expect(words(finger(plan, [[100, 54, 0], [108, 55, 16], [180, 56, 100]]))).toEqual(['claim', 'choose']);
    expect(words(finger(plan, [[100, 54, 0], [103, 44, 16], [103, 0, 60]]))).toEqual(['leave']);
  });

  it('held and up fills step by step, and lifts with the number it shows', () => {
    const notch = notchOf(8);
    const said = finger(plan, held([x('water'), 54], [x('water'), 54 - notch * 3 - 8]));
    expect(said.filter((s) => s.word === 'step').map((s) => s.n)).toEqual([3, 4, 5]);
    expect(did(said)).toEqual([{ word: 'fill', k: k('water'), n: 5 }]);
    // Never more than the whole of it
    expect(did(finger(plan, held([x('read'), 54], [x('read'), 54 - FILL_TRAVEL - 60])))).toEqual([{ word: 'fill', k: k('read'), n: 5 }]);
  });

  it('back down before it lifts leaves everything as it was', () => {
    expect(did(finger(plan, held([x('water'), 54], [x('water'), -40], [x('water'), 54])))).toEqual([]);
    expect(did(finger(plan, held([x('walk'), 54], [x('walk'), 54 - PULL - 10], [x('walk'), 50])))).toEqual([]);
  });

  it('a prayer is filled the same way, a done one is taken back, and one to come does nothing', () => {
    expect(did(finger(plan, held([x('Asr'), 54], [x('Asr'), 54 - PULL - 6])))).toEqual([{ word: 'fill', k: k('Asr'), n: 1 }]);
    expect(did(finger(plan, held([x('Fajr'), 54], [x('Fajr'), 54 + PULL + 6])))).toEqual([{ word: 'fill', k: 0, n: 0 }]);
    expect(did(finger(plan, held([x('Isha'), 54], [x('Isha'), -30])))).toEqual([]);
  });

  it('held and sideways slides after all: it names what it passes, and does nothing', () => {
    const said = finger(plan, held([x('walk'), 54], [x('gym'), 60]));
    expect(did(said)).toEqual([]);
    expect(said.filter((s) => s.word === 'choose').at(-1)!.k).toBe(k('gym'));
  });

  it('held and down takes it out of the row, to put it where it lifts', () => {
    const said = finger(plan, held([x('walk'), 54], [x('walk'), 90], [x('gym') + 8, 95]));
    // Among the others: after all up to the gym
    expect(did(said)).toEqual([{ word: 'move', k: k('walk'), n: k('gym') }]);
    expect(did(finger(plan, held([x('gym'), 54], [x('gym'), 90], [2, 95])))).toEqual([{ word: 'move', k: k('gym'), n: 1 }]);
    expect(did(finger(plan, held([x('gym'), 54], [x('gym'), 90], [2, 95], [x('gym'), 95])))).toEqual([]);
    expect(did(finger(plan, held([x('gym'), 54], [x('gym'), 90], [100, 260])))).toEqual([]);
  });

  it('a pull while sliding fills the piece it is on, and a thumb’s arc is no pull', () => {
    const said = finger(plan, [[60, 54, 0], [70, 54, 16], [x('read'), 54, 200], [x('read'), 40, 230], [x('read'), 54 - 60, 300], [x('read'), 54 - 60, 420]]);
    expect(did(said)).toEqual([expect.objectContaining({ word: 'fill', k: k('read') })]);
  });

  describe('at an end that leads to another day', () => {
    const both = planOf(DAY, WIDTH, false, { before: true, after: true });
    const roll = (points: Point[], p = both) => finger(p, points).filter((s) => s.word === 'roll' || s.word === 'sign').map((s) => [s.word, s.n]);
    /** From the middle to `to`, in 160 ms, and lifted there at once. */
    const slide = (to: number, ...then: Point[]): Point[] => [[170, 54, 0], ...Array.from({ length: 10 }, (_, i): Point => [170 + ((to - 170) * (i + 1)) / 10, 54, 16 * (i + 1)]), ...then];

    it('lifting there goes to it, at once and without going past the bar', () => {
      expect(roll(slide(GO_AT))).toEqual([['roll', -1]]);
      expect(roll(slide(WIDTH - GO_AT))).toEqual([['roll', 1]]);
      expect(roll(slide(-14))).toEqual([['roll', -1]]);
    });

    it('lifting on the first piece, or after turning back, stays', () => {
      expect(roll(slide(SIGN + 1))).toEqual([]);
      expect(roll(slide(SIGN - 4))).toEqual([]);
      expect(roll(slide(2, [2, 54, 300], [10, 54, 330], [40, 54, 360]))).toEqual([]);
    });

    it('nothing goes by itself: however long it waited there, turning back stays, and lifting goes once', () => {
      expect(roll(slide(2, [2, 54, 900], [2, 54, 2400], [40, 54, 2460], [90, 54, 2500]))).toEqual([]);
      expect(roll(slide(2, [2, 54, 900], [2, 54, 2400]))).toEqual([['roll', -1]]);
    });

    it('says how near it is, for the words and the ticks', () => {
      expect(finger(both, slide(2, [2, 54, 200], [40, 54, 260])).filter((s) => s.word === 'beside').map((s) => s.n)).toEqual([-1, -3, -1]);
    });

    it('a slide that begins at the end goes along the day, and outwards it goes to the other', () => {
      expect(roll([[14, 54, 0], [30, 54, 40], [120, 54, 120]])).toEqual([]);
      expect(roll([[14, 54, 0], [6, 54, 30], [2, 54, 60]])).toEqual([['roll', -1]]);
      expect(roll([[4, 54, 0], [13, 54, 40], [15, 54, 80]])).toEqual([]);
    });

    it('a tap on the sign goes there, and one on the first piece opens it', () => {
      const tap = (x0: number) => {
        const h = newHand();
        handDown(h, 7, 0, x0, 54, 0, signAt(both, x0));
        handTick(h, both, 500);
        handUp(h, both, 7, 520);
        return heard(h).map((s) => s.word).filter((w) => w !== 'rest');
      };
      expect(tap(5)).toEqual(['sign']);
      expect(tap(WIDTH - 5)).toEqual(['sign']);
      expect(tap(both.base[0]!)).not.toContain('sign');
    });

    it('where no day is beside it the end means nothing, and the bar keeps its whole room', () => {
      expect(roll(slide(-14), plan)).toEqual([]);
      expect(signAt(plan, 2)).toBe(0);
      expect(plan.base[0]! - plan.w[0]! / 2).toBeCloseTo(0);
      expect(both.base[0]! - both.w[0]! / 2).toBeCloseTo(SIGN);
      expect(both.base.at(-1)! + both.w.at(-1)! / 2).toBeCloseTo(WIDTH - SIGN);
    });
  });

  it('two fingers pinch, and nothing is done as they leave', () => {
    const h = newHand();
    handDown(h, 1, 2, 100, 54, 0);
    handDown(h, 2, 5, 200, 54, 30);
    handMove(h, plan, 2, 150, 54, 60, 0, plan.base);
    expect(heard(h)).toEqual([{ word: 'claim', k: 2, n: 0 }, { word: 'pinch', k: -1, n: 0.5 }]);
    handUp(h, plan, 1, 90);
    handMove(h, plan, 2, 10, 300, 100, 0, plan.base);
    handTick(h, plan, 900);
    handUp(h, plan, 2, 1000);
    expect(heard(h).map((s) => s.word)).toEqual(['pinched', 'rest']);
    expect(h.mode).toBe('none');
  });

  it('a palm that lands while it fills changes nothing', () => {
    const h = newHand();
    handDown(h, 1, k('water'), x('water'), 54, 0);
    passes(h, HOLD_MS + 20);
    handMove(h, plan, 1, x('water'), 0, 400, 0, plan.base);
    handDown(h, 2, 0, 20, 100, 420);
    handMove(h, plan, 2, 90, 20, 430, 0, plan.base);
    handUp(h, plan, 2, 440);
    handUp(h, plan, 1, 600);
    expect(did(heard(h))).toEqual([expect.objectContaining({ word: 'fill', k: k('water') })]);
  });

  it('a moment in which the phone was busy is not a finger at rest', () => {
    const h = newHand();
    handDown(h, 1, 2, 100, 54, 0);
    handTick(h, plan, 16);
    // Half a second later the first frame comes, and only then what the finger did meanwhile
    handTick(h, plan, 540);
    expect(h.mode).toBe('wait');
    handMove(h, plan, 1, 130, 54, 541, 3, plan.base);
    expect(h.mode).toBe('slide');
  });

  it('the phone taking the finger away does nothing', () => {
    const h = newHand();
    handDown(h, 1, k('water'), x('water'), 54, 0);
    passes(h, HOLD_MS + 20);
    handMove(h, plan, 1, x('water'), -40, 400, 0, plan.base);
    heard(h);
    handLost(h);
    expect(did(heard(h))).toEqual([]);
    expect(h.mode).toBe('none');
  });
});

/**
 * Many hands. Each gesture as people make it, unsteady and at every pace, on an
 * ordinary day and on a very full one: how often does something else come of it?
 */
describe('many hands', () => {
  const MANY = 4000;
  type Made = { points: Point[]; plan?: SlidePlan; ok: (said: HandSays[], p: SlidePlan) => boolean };
  const steady = (r: ReturnType<typeof chance>, points: Point[]): Point[] => points.map(([px, py, t], i) => (i ? [px + r.shake(1.2), py + r.shake(1.2), t] : [px, py, t]));
  const along = (from: [number, number], to: [number, number], start: number, ms: number, rate: number, bend = 0): Point[] => {
    const n = Math.max(2, Math.round(ms / rate));
    return Array.from({ length: n }, (_, i) => {
      const f = (i + 1) / n;
      const e = f * f * (3 - 2 * f);
      return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e - bend * 4 * e * (1 - e), start + ms * f];
    });
  };
  const run = (name: string, make: (r: ReturnType<typeof chance>, p: SlidePlan) => Made, few = 0) => {
    it(name, () => {
      let bad = 0;
      let first = '';
      [plan, full].forEach((p, d) => {
        const r = chance(97 + d);
        for (let i = 0; i < MANY; i += 1) {
          const { points, ok, plan: on = p } = make(r, p);
          const said = finger(on, points);
          if (!ok(said, p)) {
            bad += 1;
            first ||= JSON.stringify({ i, said: said.slice(-4), points: points.filter((_, j) => j % 6 === 0 || j === points.length - 1).map((q) => q.map(Math.round)) });
          }
        }
      });
      if (process.env.HANDS) process.stdout.write(`${name}: ${bad} wrong of ${MANY * 2}${first ? ` ${first}` : ''}\n`);
      expect([bad > few, bad > few ? first : '']).toEqual([false, '']);
    });
  };
  const rates = [16.7, 11.1, 8.3];
  const rate = (r: ReturnType<typeof chance>) => rates[Math.floor(r.next() * 3)]!;
  const only = (word: string) => (said: HandSays[]) => did(said).length === 1 && did(said)[0]!.word === word;

  run('a tap opens', (r) => {
    const [px, py, ms] = [r.in(4, WIDTH - 4), r.in(20, 100), r.in(30, 700)];
    return { points: steady(r, [[px, py, 0], ...along([px, py], [px + r.shake(3), py + r.shake(3)], 0, ms, rate(r))]), ok: only('open') };
  });
  run('a slide with the thumb’s arc only slides', (r) => {
    const a = r.in(4, WIDTH - 4);
    const far = r.in(24, 320) * (r.next() < 0.5 ? -1 : 1);
    const b = Math.max(1, Math.min(WIDTH - 1, a + far));
    const to = Math.abs(b - a) < 24 ? WIDTH - a : b;
    const y = r.in(30, 90);
    const long = Math.abs(to - a);
    // As slow as 5 mm a second; slower than that, a finger that has just come down is at rest
    // A thumb turns round its own joint: the longer the way, the more it bends, and it seldom ends level
    return { points: steady(r, [[a, y, 0], ...along([a, y], [to, y + r.shake(long * 0.16)], r.in(0, 120), r.in(90, Math.min(1600, long / 0.035)), rate(r), r.in(0, long * 0.13))]), ok: (said) => !did(said).length && said[0]?.word === 'claim' };
    // The slowest of them are held first, for they hardly move for a third of a second. They slide after all
  });
  run('a scroll from the bar is the page’s', (r) => {
    const [px, py] = [r.in(4, WIDTH - 4), r.in(20, 110)];
    const far = r.in(30, 420) * (r.next() < 0.7 ? -1 : 1);
    return { points: steady(r, [[px, py, 0], ...along([px, py], [px + r.shake(Math.abs(far) * 0.3), py + far], r.in(0, 160), r.in(60, 700), rate(r))]), ok: (said) => words(said).join() === 'leave' };
  });
  const holding = (r: ReturnType<typeof chance>, p: SlidePlan, which: (q: SlidePiece) => boolean, days: readonly SlidePiece[]) => {
    const all = days.map((q, i) => [q, i] as const).filter(([q]) => which(q));
    const [q, i] = all[Math.floor(r.next() * all.length)]!;
    const start: [number, number] = [p.base[i]! + r.shake(1), r.in(42, 66)];
    const wait = r.in(HOLD_MS + 40, 900);
    return { q, i, start, wait, still: along(start, [start[0] + r.shake(2), start[1] + r.shake(2)], 0, wait, rate(r)) };
  };
  const daysOf = (p: SlidePlan) => (p === full ? FULL : DAY);
  run('held and up only fills, to the step it showed', (r, p) => {
    const { i, q, start, wait, still } = holding(r, p, (s) => s.stops.length > 1 && s.at < s.stops.length - 1, daysOf(p));
    const up = q.stops.length === 2 ? r.in(PULL + 12, 130) : r.in(30, 150);
    const top: [number, number] = [start[0] + r.shake(up * 0.3), start[1] - up];
    const ms = r.in(120, 900);
    const rest = along(top, top, wait + ms, r.in(90, 400), rate(r));
    return {
      points: steady(r, [[...start, 0], ...still, ...along(start, top, wait, ms, rate(r)), ...rest]),
      ok: (said) => only('fill')(said) && did(said)[0]!.k === i && (q.stops.length === 2 || said.filter((s) => s.word === 'step').at(-1)!.n === did(said)[0]!.n),
    };
  });
  run('held and along only slides, and does nothing', (r, p) => {
    const { start, wait, still } = holding(r, p, () => true, daysOf(p));
    const to = start[0] > WIDTH / 2 ? r.in(2, start[0] - 40) : r.in(start[0] + 40, WIDTH - 2);
    const long = Math.abs(to - start[0]);
    return {
      points: steady(r, [[...start, 0], ...still, ...along(start, [to, start[1] + r.shake(long * 0.2)], wait, r.in(150, 1500), rate(r), r.in(0, long * 0.12))]),
      ok: (said) => !did(said).length,
    };
  });
  run('held and down only moves', (r, p) => {
    const { start, wait, still } = holding(r, p, (s) => s.moves && s.at === 0, daysOf(p));
    const down: [number, number] = [start[0] + r.shake(7), start[1] + r.in(26, 60)];
    const to: [number, number] = [r.in(2, WIDTH - 2), start[1] + r.in(20, 90)];
    const ms = r.in(80, 400);
    return {
      points: steady(r, [[...start, 0], ...still, ...along(start, down, wait, ms, rate(r)), ...along(down, to, wait + ms, r.in(150, 1500), rate(r))]),
      ok: (said) => did(said).length <= 1 && did(said).every((s) => s.word === 'move') && !words(said).some((w) => w === 'step'),
    };
  });

  /** A thumb isn't a pencil: its middle rolls by some points while it presses. An iPhone tells of all of it. */
  const thumb = (r: ReturnType<typeof chance>, [px, py]: [number, number], ms: number, roll: number): Point[] => {
    const a = r.in(0, 2 * Math.PI);
    const n = Math.max(3, Math.round(ms / 8.3));
    return Array.from({ length: n }, (_, i): Point => {
      const f = (i + 1) / n;
      const e = roll * (1 - (1 - f) ** 2);
      return [px + Math.cos(a) * e, py + Math.sin(a) * e, ms * f];
    });
  };
  run('a tap of a rolling thumb opens what it came down on', (r, p) => {
    const from: [number, number] = [r.in(4, WIDTH - 4), r.in(20, 100)];
    const on = tapAt(newSim(p, 4), p, from[0], from[1]);
    return { points: [[...from, 0], ...thumb(r, from, r.in(50, 280), r.in(3, 9.5))], ok: (said) => only('open')(said) && did(said)[0]!.k === on };
  });
  run('held by a drifting thumb and pulled on a slant, it does that one, and never goes to another day', (r, p) => {
    const day = daysOf(p);
    const both = planOf(day, WIDTH, false, { before: true, after: true });
    const all = day.map((q, i) => [q, i] as const).filter(([q]) => q.stops.length === 2);
    const [q, i] = all[Math.floor(r.next() * all.length)]!;
    const sim = newSim(both, 4);
    const start: [number, number] = [sim.x[i]! + sim.ww[i]! / 2, r.in(42, 66)];
    const wait = r.in(HOLD_MS + 130, 900);
    const still = thumb(r, start, wait, r.in(0, 8));
    const [hx, hy] = still.at(-1)!;
    const way = q.at ? 1 : -1;
    const slant = (r.in(-35, 35) * Math.PI) / 180;
    const far = r.in(PULL + 16, 130);
    const to: [number, number] = [hx + Math.sin(slant) * far, hy + way * Math.cos(slant) * far];
    const ms = r.in(150, 600);
    return {
      plan: both,
      points: steady(r, [[...start, 0], ...still, ...along([hx, hy], to, wait, ms, rate(r)), ...along(to, to, wait + ms, r.in(90, 300), rate(r))]),
      ok: (said) => only('fill')(said) && did(said)[0]!.k === i && !said.some((w) => w.word === 'roll'),
    };
  });
  run('a very short slip sideways is still a tap', (r) => {
    const from: [number, number] = [r.in(20, WIDTH - 20), r.in(30, 90)];
    const by = r.in(10, TAP_FAR - 0.5) * (r.next() < 0.5 ? -1 : 1);
    return { points: [[...from, 0], ...along(from, [from[0] + by, from[1] + by * 0.2], 0, r.in(60, 220), rate(r))], ok: only('open') };
  });
});
