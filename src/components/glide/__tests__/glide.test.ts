import { choiceAt, glideDown, glideLost, glideMove, glideSaid, glideUp, newGlide, slots, thumbAt, trackOf, type Glide, type GlidePlace, type GlideRules } from '../glide';

const ROW: GlideRules = { beside: 24, over: 56, grip: false, rests: 0 };
/** Four tabs as on a phone 390 wide. */
const TABS = slots(4, 278, 68, 6, 2, false);
const middle = (i: number, places = TABS) => places[i]!.x + places[i]!.w / 2;

/** One finger along the points; what came of it. */
function finger(points: readonly (readonly [number, number])[], { places = TABS, rules = ROW, home = 0, lifts = true, ms = 16 }: { places?: GlidePlace[]; rules?: GlideRules; home?: number; lifts?: boolean; ms?: number } = {}) {
  const g: Glide = newGlide();
  const said: string[] = [];
  const hear = () => said.push(...glideSaid(g).map(({ word, n }) => (word === 'pass' || word === 'land' ? `${word} ${n}` : word)));
  glideDown(g, 1, points[0]![0], points[0]![1], 0);
  points.slice(1).forEach(([x, y], i) => {
    glideMove(g, places, rules, home, 1, x, y, (i + 1) * ms);
    hear();
  });
  if (lifts) glideUp(g, 1);
  else glideLost(g);
  hear();
  return said;
}
const line = (a: readonly [number, number], b: readonly [number, number], n = 20) => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as const);

describe('what a finger on a row of choices means', () => {
  it('a tap is none of it', () => {
    expect(finger([[middle(1), 30]])).toEqual([]);
    expect(finger([[middle(1), 30], [middle(1) + 4, 33]])).toEqual([]);
  });

  it('gliding names each once, and chooses the one it is let go on', () => {
    expect(finger(line([middle(0), 34], [middle(3), 34]))).toEqual(['claim', 'pass 0', 'pass 1', 'pass 2', 'pass 3', 'land 3']);
    expect(finger([...line([middle(0), 34], [middle(2), 34]), ...line([middle(2), 34], [middle(1), 34])])).toEqual(['claim', 'pass 0', 'pass 1', 'pass 2', 'pass 1', 'land 1']);
  });

  it('up or down is the page’s, and stays it', () => {
    expect(finger([...line([middle(1), 34], [middle(1) + 5, 90]), [middle(3), 90]])).toEqual(['leave']);
  });

  it('off the row nothing is chosen, and back on it something is', () => {
    const off = [...line([middle(0), 34], [middle(2), 34]), ...line([middle(2), 34], [middle(2), -80])];
    expect(finger(off)).toEqual(['claim', 'pass 0', 'pass 1', 'pass 2', 'pass -1', 'lost']);
    expect(finger([...off, ...line([middle(2), -80], [middle(1), 30])]).at(-1)).toBe('land 1');
  });

  it('a little past the end is still the last one; on the button beside the bar it is off', () => {
    const end = TABS[3]!.x + TABS[3]!.w;
    expect(finger(line([middle(2), 34], [end + 18, 34])).at(-1)).toBe('land 3');
    expect(finger(line([middle(2), 34], [end + 40, 34])).at(-1)).toBe('lost');
  });

  it('a call or the way back takes the finger, and nothing comes of it', () => {
    expect(finger(line([middle(0), 34], [middle(3), 34]), { lifts: false }).at(-1)).toBe('lost');
  });

  it('a second finger before it glides is nothing; after that it isn’t heard', () => {
    const g = newGlide();
    glideDown(g, 1, middle(0), 30, 0);
    glideDown(g, 2, middle(2), 30, 5);
    glideMove(g, TABS, ROW, 0, 1, middle(1), 30, 20);
    glideUp(g, 1);
    expect(glideSaid(g).map((s) => s.word)).toEqual(['leave']);
    const h = newGlide();
    glideDown(h, 1, middle(0), 30, 0);
    glideMove(h, TABS, ROW, 0, 1, middle(1), 30, 20);
    glideDown(h, 2, middle(3), 30, 25);
    glideMove(h, TABS, ROW, 0, 2, middle(0), 30, 30);
    glideUp(h, 2);
    expect(h.mode).toBe('glide');
    glideUp(h, 1);
    expect(glideSaid(h).at(-1)).toEqual({ word: 'land', n: 1 });
  });

  it('a row wider than the screen glides from the chosen one, and scrolls from any other', () => {
    const rules = { ...ROW, grip: true };
    expect(finger(line([middle(1), 34], [middle(2), 34]), { rules, home: 1 }).at(-1)).toBe('land 2');
    expect(finger(line([middle(2), 34], [middle(3), 34]), { rules, home: 1 })).toEqual(['leave']);
  });

  it('with large text a finger that rested first is left to the iPhone, which shows the choice large', () => {
    const rules = { ...ROW, rests: 350 };
    expect(finger(line([middle(0), 34], [middle(1), 34], 10), { rules, ms: 200 })).toEqual(['leave']);
    expect(finger(line([middle(0), 34], [middle(1), 34], 10), { rules }).at(-1)).toBe('land 1');
  });

  it('a still thumb between two never flickers', () => {
    const edge = TABS[0]!.x + TABS[0]!.w + 1;
    const shaking = Array.from({ length: 40 }, (_, i) => [edge + (i % 2 ? 2 : -2), 34] as const);
    expect(finger([[middle(0), 34], ...shaking]).filter((w) => w.startsWith('pass'))).toHaveLength(1);
  });

  it('never lands on one that can’t be chosen', () => {
    const places = TABS.map((p, i) => (i === 2 ? { ...p, w: 0 } : p));
    expect(finger(line([middle(0), 34], [middle(2), 34]), { places }).some((w) => w === 'land 2')).toBe(false);
  });
});

/** The same numbers every time. */
function random(seed: number) {
  let n = seed;
  return (from: number, to: number) => {
    n = (n * 16807) % 2147483647;
    return from + ((n % 100000) / 100000) * (to - from);
  };
}

it('two thousand random touches: each does one thing, and the right one', () => {
  const r = random(11);
  const wrong: string[] = [];
  for (let i = 0; i < 2000; i += 1) {
    const from = [r(0, 278), r(0, 68)] as const;
    const kind = i % 4;
    const to = kind === 0 ? ([from[0] + r(-4, 4), from[1] + r(-4, 4)] as const) : kind === 1 ? ([from[0] + r(-25, 25), from[1] - r(40, 400)] as const) : ([r(-10, 288), from[1] + r(-8, 8)] as const);
    const words = finger(line(from, to, Math.round(r(3, 25))), { home: 1 });
    const far = Math.abs(to[0] - from[0]);
    const lands = words.filter((w) => w.startsWith('land'));
    const right = choiceAt(TABS, ROW, to[0], to[1], -1);
    if (kind < 2 ? words.some((w) => w !== 'leave') : far < 7 ? words.length : lands.length !== 1) wrong.push(`${i}: ${words.join()}`);
    // It keeps the one it is on for a few points past its edge
    else if (kind >= 2 && lands.length && Math.abs(Number(lands[0]!.slice(5)) - right) > (Math.min(...TABS.map((p) => Math.min(Math.abs(p.x - to[0]), Math.abs(p.x + p.w - to[0])))) <= 6 ? 1 : 0)) wrong.push(`${i}: ${lands[0]} for ${right}`);
  }
  expect(wrong).toEqual([]);
});

describe('where things are', () => {
  it('places are equal, and begin on the right where the page reads from there', () => {
    expect(TABS.map((p) => p.w)).toEqual([65, 65, 65, 65]);
    expect(slots(4, 278, 68, 6, 2, true).map((p) => p.x)).toEqual([...TABS].reverse().map((p) => p.x));
    expect(slots(4, 0, 0, 6, 2, false)).toEqual([]);
  });

  it('the thumb goes with the finger, stays in the row, and is on a choice at its middle', () => {
    const track = trackOf(slots(4, 278, 68, 6, 2, true));
    expect(thumbAt(track, -50)).toEqual([middle(0), 65]);
    expect(thumbAt(track, 900)).toEqual([middle(3), 65]);
    for (let i = 0; i < 4; i += 1) expect(thumbAt(track, middle(i))[0]).toBeCloseTo(middle(i));
    let last = 0;
    for (let x = 0; x < 278; x += 1) {
      const [at] = thumbAt(track, x);
      expect(at).toBeGreaterThanOrEqual(last);
      last = at;
    }
  });
});
