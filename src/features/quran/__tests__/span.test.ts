import { footFor, inSight, nextSpan, type Span } from '../span';

const COUNT = 6236;
// Any height, the same each time
const tall = (at: number) => 90 + ((at * 7919) % 97) * 9;
const sum = (hs: number[]) => hs.reduce((a, b) => a + b, 0);

/** A phone: it keeps the first piece in sight in its place, and tells after each change. As Android does, it first pulls back a list that has become too short. */
function phone(start: number, { window = 700, first = 8, more = 12, h = tall } = {}) {
  const of = ([from, to]: Span) => Array.from({ length: to - from }, (_, i) => h(from + i));
  let span: Span = [start, Math.min(COUNT, start + first)];
  let [top, foot] = [0, 0];
  const look = () => ({ span, heights: of(span), top, window, count: COUNT, more, foot });
  const end = () => Math.max(0, sum(of(span)) + foot - window);
  const rest = () => {
    for (let i = 0; i < 80; i++) {
      if (span[1] === COUNT && span[0] <= start) foot = Math.max(foot, footFor(sum(of([start, COUNT])), window, 0));
      const next = nextSpan(look());
      if (next === span) return;
      const by = next[0] < span[0] ? sum(of([next[0], span[0]])) : -sum(of([span[0], next[0]]));
      span = next;
      top = Math.max(0, Math.min(end(), Math.min(top, end()) + by));
    }
    throw new Error('It never came to rest');
  };
  rest();
  return {
    scroll: (by: number) => { top = Math.max(0, Math.min(end(), top + by)); rest(); },
    look, seen: () => inSight(look()), end: () => sum(of([0, COUNT])) + foot - window,
    /** How far down the whole Quran someone is. */
    depth: () => sum(of([0, span[0]])) + top,
    get span() { return span; },
  };
}
// The Arabic alone, by pages, at the largest size
const PAGES = { first: 3, more: 2, h: (at: number) => 500 + ((at * 7919) % 97) * 15 };

it.each([['verses', {}], ['pages', PAGES], ['verses on a tablet', { window: 1300 }], ['pages on a small phone', { ...PAGES, window: 480 }]])('%s: opens with the piece asked for at the top, and stays there while more is laid out around it', (_, how) => {
  for (const at of [0, 1, 5, 261, 3000, 5241, 6200, COUNT - 3, COUNT - 1]) {
    const p = phone(at, how);
    expect(p.depth()).toBe(sum(Array.from({ length: at }, (_, i) => (('h' in how && how.h) || tall)(i))));
  }
});

it.each([['verses', {}], ['pages', PAGES]])('%s: scrolls both ways exactly as far as the hand moved, with never too little or too much laid out', (_, how) => {
  const p = phone(3000, how);
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 1200; i++) {
    const before = p.depth();
    const by = Math.round((rnd() - (i < 600 ? 0.8 : 0.2)) * 2600);
    p.scroll(by);
    expect(p.depth()).toBe(Math.max(0, Math.min(p.end(), before + by)));
    const { heights, top } = p.look();
    expect(top >= 2100 || p.span[0] === 0).toBe(true);
    expect(sum(heights) - top - 700 >= 2100 || p.span[1] === COUNT).toBe(true);
    expect(sum(heights)).toBeLessThan(700 * 25);
  }
});

it('what is in sight: whole pieces, or a third of the window of a longer one', () => {
  const at = (top: number, heights: number[]) => inSight({ span: [10, 10 + heights.length], heights, top, window: 600, count: 100, more: 12, foot: 0 });
  expect(at(0, [200, 200, 200, 200])).toEqual([10, 12]);
  expect(at(50, [200, 200, 200, 200])).toEqual([11, 12]);
  expect(at(900, [300, 2000, 300])).toEqual([11, 11]);
  expect(at(0, [])).toBeNull();
});
