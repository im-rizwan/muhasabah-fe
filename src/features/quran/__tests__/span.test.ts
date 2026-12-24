import { FIRST, inSight, nextSpan, type Span } from '../span';

const COUNT = 6236;
// Any height, the same each time
const tall = (at: number) => 90 + ((at * 7919) % 97) * 9;
const of = ([from, to]: Span) => Array.from({ length: to - from }, (_, i) => tall(from + i));
const sum = (hs: number[]) => hs.reduce((a, b) => a + b, 0);

/** A phone: it keeps the first piece in sight in its place, and tells after each change. */
function phone(start: number, window = 700) {
  let span: Span = [start, Math.min(COUNT, start + FIRST)];
  let top = 0;
  const look = () => ({ span, heights: of(span), top, window, count: COUNT });
  const rest = () => {
    for (let i = 0; i < 50; i++) {
      const next = nextSpan(look());
      if (next === span) return;
      top += next[0] < span[0] ? sum(of([next[0], span[0]])) : -sum(of([span[0], next[0]]));
      span = next;
    }
    throw new Error('It never came to rest');
  };
  const clamp = () => (top = Math.max(0, Math.min(top, sum(of(span)) - window)));
  rest();
  return { scroll: (by: number) => { top += by; clamp(); rest(); }, look, seen: () => inSight(look())!, place: () => ({ at: span[0], top }), get span() { return span; } };
}
/** How far down the whole Quran someone is. */
const depth = ({ at, top }: { at: number; top: number }) => sum(of([0, at])) + top;

it('opens with the piece asked for at the top, and stays there while more is laid out around it', () => {
  for (const at of [0, 1, 5, 261, 3000, 5241, 6200]) expect(phone(at).seen()[0]).toBe(at);
});

it('scrolls through all of it both ways, exactly as far as the hand moved, with never too little or too much laid out', () => {
  const p = phone(3000);
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {
    const before = depth(p.place());
    const by = Math.round((rnd() - (i < 750 ? 0.8 : 0.2)) * 2600);
    p.scroll(by);
    const end = sum(of([0, COUNT])) - 700;
    expect(Math.abs(depth(p.place()) - Math.max(0, Math.min(end, before + by)))).toBeLessThan(1);
    const { heights, top } = p.look();
    expect(top >= 2100 || p.span[0] === 0).toBe(true);
    expect(sum(heights) - top - 700 >= 2100 || p.span[1] === COUNT).toBe(true);
    expect(sum(heights)).toBeLessThan(700 * 22);
  }
});

it('what is in sight: whole pieces, or a third of the window of a longer one', () => {
  const at = (top: number, heights: number[]) => inSight({ span: [10, 10 + heights.length], heights, top, window: 600, count: 100 });
  expect(at(0, [200, 200, 200, 200])).toEqual([10, 12]);
  expect(at(50, [200, 200, 200, 200])).toEqual([11, 12]);
  expect(at(900, [300, 2000, 300])).toEqual([11, 11]);
  expect(at(0, [])).toBeNull();
});
