import { heldTo, merged, plainText } from '../merge';

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
type Json = Record<string, any>;

/** Any version of a record a device could be holding: few ids and few times, so they often collide. */
function made(kind: string, r: () => number): Json {
  const int = (n: number) => Math.floor(r() * n);
  const chance = (p: number) => r() < p;
  const time = () => 1 + int(6);
  const thing = (id: string) => ({ id, at: id.charCodeAt(0), changed: time(), size: int(3), ...(chance(0.2) ? { notes: 'n' } : null), ...(chance(0.2) ? { dropped: 1 } : null) });
  const some = (ids: string[]) => ids.filter(() => chance(0.5)).map(thing);
  const maybe = (key: string, value: unknown, p = 0.5) => (chance(p) ? { [key]: value } : null);
  const gone = maybe('gone', Object.fromEntries(['a', 'b', 'f', 'tick/h'].filter(() => chance(0.4)).map((id) => [id, time()])));
  switch (kind) {
    case 'day':
      return { ...maybe('quran', some(['a', 'b', 'c'])), ...maybe('prayers', some(['f', 'g'])), ...maybe('ticks', { h: { amount: int(3), changed: time() } }), ...maybe('newer', some(['x', 'y'])), ...maybe('mood', int(3)), ...gone };
    case 'list':
      return { items: some(['a', 'b', 'f']), ...gone };
    case 'skill':
      return { ...thing('s'), topics: some(['a', 'b', 'f']), ...gone };
    case 'habit':
      return { ...thing('h'), spans: [{ target: int(3) }], spansAt: time(), order: int(3), orderAt: time(), ...maybe('archived', time()) };
    case 'goal':
      return { ...thing('g'), steps: ['a', 'b'].filter(() => chance(0.5)).map((id) => ({ id, title: `t${int(2)}` })) };
    default:
      return { changed: time(), name: `n${int(3)}`, times: chance(0.6) ? { changed: time(), method: int(3) } : null };
  }
}

it.each(['day', 'list', 'skill', 'habit', 'goal', 'profile'])('gives the same %s in any order, however often', (kind) => {
  const r = rng(kind.length * 7919);
  const check = (from: Json[], one: Json, others: Json[]) => {
    for (const other of others) if (plainText(one) !== plainText(other)) throw new Error(JSON.stringify([...from, one, other]));
  };
  for (let i = 0; i < 5000; i++) {
    const [a, b, c] = [made(kind, r), made(kind, r), made(kind, r)] as [Json, Json, Json];
    const both = merged(a, b);
    check([a, b], both, [merged(b, a), merged(both, b), merged(a, both), merged(both, both)]);
    check([a, b, c], merged(both, c), [merged(a, merged(b, c)), merged(merged(c, a), b), merged(merged(b, c), a)]);
  }
});

const entry = (id: string, changed: number, more = {}) => ({ id, at: 1, changed, ...more });

it('keeps what each device added', () => {
  expect(merged<Json>({ dhikr: [entry('a', 1, { count: 33 })] }, { dhikr: [entry('b', 2, { count: 33 })], prayers: [entry('p', 2)] })).toEqual({ dhikr: [entry('a', 1, { count: 33 }), entry('b', 2, { count: 33 })], prayers: [entry('p', 2)] });
});
it('lets the later choice win, for a removal too', () => {
  expect(merged<Json>({ dhikr: [entry('a', 5)] }, { gone: { a: 6 } })).toEqual({ gone: { a: 6 } });
  expect(merged<Json>({ dhikr: [entry('a', 7)] }, { gone: { a: 6 } })).toEqual({ dhikr: [entry('a', 7)] });
  expect(merged<Json>({ ticks: { h: { amount: 5, changed: 3 } } }, { gone: { 'tick/h': 4 } })).toEqual({ gone: { 'tick/h': 4 } });
});
it('keeps a new name from one phone and a new size from another', () => {
  const habit = entry('h', 1, { name: 'Quran', spans: [{ target: 1 }], order: 0 });
  expect(merged<Json>({ ...habit, name: 'Morning Quran', changed: 9 }, { ...habit, spans: [{ target: 5 }], spansAt: 4 })).toMatchObject({ name: 'Morning Quran', spans: [{ target: 5 }] });
});
it('never drops what a newer app added to a day', () => {
  expect(merged<Json>({ dhikr: [entry('a', 1)] }, { moods: [entry('m', 1)], weather: 'rain' })).toEqual({ dhikr: [entry('a', 1)], moods: [entry('m', 1)], weather: 'rain' });
});
it('holds a clock that is far ahead to the server’s time', () => {
  const d = { dhikr: [entry('a', 900), entry('b', 3)], gone: { c: 900 }, ticks: { h: { amount: 1, changed: 900 } }, order: 1, orderAt: 900 };
  expect(heldTo(d, 10)).toEqual({ dhikr: [entry('a', 10), entry('b', 3)], gone: { c: 10 }, ticks: { h: { amount: 1, changed: 10 } }, order: 1, orderAt: 10 });
  expect(heldTo(d, 1000)).toBe(d);
});
