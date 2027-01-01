import { EDGE, edgeSpeed, orderWith, topOf, wholeOf } from '../drag-list';

const TALL = { FAJR: 28, a: 64, b: 64, ZUHR: 28, c: 84 };
const ORDER = ['FAJR', 'a', 'b', 'ZUHR', 'c'];
const at = (key: string, top: number) => orderWith(ORDER, TALL, key, top).join(' ');

it('knows where each stands', () => {
  expect(ORDER.map((k) => topOf(ORDER, TALL, k))).toEqual([0, 28, 92, 156, 184]);
  expect(wholeOf(ORDER, TALL)).toBe(268);
});

it('puts a carried row where it is nearest, up and down alike', () => {
  const home = topOf(ORDER, TALL, 'a');
  expect(at('a', home)).toBe(ORDER.join(' '));
  expect([at('a', home + 31), at('a', home + 33)]).toEqual(['FAJR a b ZUHR c', 'FAJR b a ZUHR c']);
  expect([at('a', home - 13), at('a', home - 15)]).toEqual(['FAJR a b ZUHR c', 'a FAJR b ZUHR c']);
  expect([at('c', -50), at('a', 900)]).toEqual(['c FAJR a b ZUHR', 'FAJR b ZUHR c a']);
});

it('is the same whatever the order is meanwhile, so it never flutters between two', () => {
  for (let top = -20; top < 260; top += 1) {
    const once = orderWith(ORDER, TALL, 'a', top);
    expect(orderWith(once, TALL, 'a', top)).toEqual(once);
  }
});

it('moves the page only near its ends, faster the nearer, and never past a top speed', () => {
  expect(edgeSpeed(400, 50, 750)).toBe(0);
  expect(edgeSpeed(50 + EDGE + 1, 50, 750)).toBe(0);
  const [near, nearer, past] = [edgeSpeed(750 - EDGE + 10, 50, 750), edgeSpeed(740, 50, 750), edgeSpeed(900, 50, 750)];
  expect(near).toBeGreaterThan(0);
  expect(nearer).toBeGreaterThan(near);
  expect(past).toBe(900);
  expect(edgeSpeed(20, 50, 750)).toBe(-900);
  expect(edgeSpeed(10, 0, 0)).toBe(0);
});
