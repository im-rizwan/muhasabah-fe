/** Directed looks at a settled day: size of a version changed elsewhere, resume, pause, unarchive, matching ticks, old copies. */
import type { Goal } from '@/api/routine';
import { Person } from '@/ledger/__testutils__/person';
import { all, D, join, page, sync, text, T } from '@/ledger/__testutils__/two';
/** A version's own size changed on one device, and ticked in that version on another. Was wrong once. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const P = (target: number) => ({ as: 'OWN', unit: 'PAGES', target });
const MIN = { as: 'OWN', unit: 'MINUTES', target: 10 };
const goal = async (p: Person, id: string, kind = 'REACH', target = 100) => (await p.send<Goal>('POST', '/routine/goals', { kind, title: 'x', itemIds: [id], target, startDate: D('01') })).id;
const value = async (p: Person, g: string) => (await p.goals()).find((x) => x.id === g)!.value;
const see = async (p: Person, h: string, d = '08') => { const c = await page(p, h, d); return c ? `${c.amount}/${c.target} ${c.span.unit}${c.kept ? ' done' : ''}${c.span.excused ? ' ex' : ''}` : 'out'; };
const post = (p: Person, h: string, way: string, d = '08') => p.send('POST', `/routine/items/${h}/${way}`, { from: D(d) });
const setUp = async (usual = 5) => {
  const p = await Person.make(T('08', '08')); const h = await p.habit({ target: usual }, D('01')); const g = await goal(p, h); const k = await goal(p, h, 'KEEP', 10);
  const r = await p.version(); await p.say(r, h, P(20), D('08')); const t = await p.version('TRAVEL', 'Travel'); await p.say(t, h, P(5), D('08')); return { p, h, g, k, r, t };
};
const twin = async (a: Person) => { const b = await Person.make(T('08', '08'), 'b'); join(b, all(a)); return b; };

describe('H1 ticked in a version whose size another device, offline, changed', () => {
  for (const [name, size] of [['20 pages', P(20)], ['10 minutes', MIN], ['left out', { as: 'OUT' }]] as const) for (const first of [0, 3]) for (const tickFirst of [true, false])
    it(`${name}, ${first} seen before, ${tickFirst ? 'tick' : 'change'} first`, async () => {
      const { p: a, h, g, k, t } = await setUp(); await a.turnOn(t, D('07'), D('20')); if (first) await a.tick(h, D('08'), first); const b = await twin(a);
      a.at = T('08', tickFirst ? '10' : '12'); await a.tick(h, D('08'), 5); const was = [await value(a, g), await value(a, k)]; expect(was).toEqual([5, 1]);
      b.at = T('08', '11'); await b.say(t, h, size, D('08')); sync(a, b); sync(b, a); expect(text(a)).toBe(text(b));
      expect([await see(a, h), await value(a, g), await value(a, k)]).toEqual([expect.stringMatching(/^5\/5 PAGES done/), 5, 1]);
    });
  it('control: on one device', async () => {
    const { p, h, g, k, t } = await setUp(); await p.turnOn(t, D('07'), D('20')); await p.tick(h, D('08'), 5); await p.say(t, h, MIN, D('08')); expect([await see(p, h), await value(p, g), await value(p, k)]).toEqual(['5/5 PAGES done', 5, 1]);
  });
  it('control: the other turned another version on', async () => {
    const { p: a, h, g, k, r } = await setUp(); const b = await twin(a); a.at = T('08', '10'); await a.tick(h, D('08'), 5); b.at = T('08', '11'); await b.say(r, h, MIN, D('08')); await b.turnOn(r, D('08'), D('20')); sync(a, b); expect([await see(a, h), await value(a, g), await value(a, k)]).toEqual(['5/5 PAGES done', 5, 1]);
  });
});

describe('H2 pause, resume, unarchive with a settled day', () => {
  for (const way of [['pause', 'resume'], ['archive', 'unarchive']] as const) for (const [amount, want] of [[3, '3/20 PAGES'], [5, '5/5 PAGES done']] as const)
    it(`${way.join('/')} after ${amount} and Ramadan 20`, async () => {
      const { p, h, g, k, r } = await setUp(); await p.tick(h, D('08'), amount); await p.turnOn(r, D('08'), D('20')); expect(await see(p, h)).toBe(want); const goals = [await value(p, g), await value(p, k)];
      await post(p, h, way[0]); expect(await see(p, h)).toBe(want); await post(p, h, way[1]); expect([await see(p, h), await value(p, g), await value(p, k)]).toEqual([want, ...goals]);
      await p.tick(h, D('08'), amount + 1); expect(await see(p, h)).toBe(want.replace(String(amount), String(amount + 1)));
      await p.tick(h, D('08'), 0); expect(await see(p, h)).toBe(want.replace(String(amount), '0').replace(' done', ''));
      p.at = T('10'); await post(p, h, 'pause', '10'); await post(p, h, 'resume', '10'); expect(await see(p, h)).toBe(want.replace(String(amount), '0').replace(' done', ''));
    });
  it('unticked, paused, then resumed: asks the size of now', async () => {
    const { p, h, r } = await setUp(); await p.tick(h, D('08'), 5); await p.turnOn(r, D('08'), D('20')); await p.tick(h, D('08'), 0); expect(await see(p, h)).toBe('0/5 PAGES'); await post(p, h, 'pause'); expect(await see(p, h)).toBe('out'); await post(p, h, 'resume'); expect(await see(p, h)).toBe('0/20 PAGES');
  });
  it('paused elsewhere with a tick here', async () => {
    const { p: a, h, g, k, r } = await setUp(); await a.tick(h, D('08'), 3); await a.turnOn(r, D('08'), D('20')); const b = await twin(a); a.at = T('08', '10'); await a.tick(h, D('08'), 20); b.at = T('08', '11'); await b.tick(h, D('08'), 0); await post(b, h, 'pause'); b.at = T('08', '09'); sync(a, b); sync(b, a); expect(text(a)).toBe(text(b)); await see(a, h); void g; void k;
  });
});

describe('H3 which tick was seen, merged both ways, and an old copy again', () => {
  for (const amount of [3, 5]) for (const later of [2, 4, 5, 7]) it(`${amount} then ${later} elsewhere`, async () => {
    const { p: a, h, r } = await setUp(); await a.tick(h, D('08'), amount); const b = await twin(a); const old = all(a);
    a.at = T('08', '10'); await a.turnOn(r, D('08'), D('20')); b.at = T('08', '11'); await b.tick(h, D('08'), later);
    const [x, y] = [all(a), all(b)]; const c = await Person.make(T('08', '12'), 'c'); const d = await Person.make(T('08', '12'), 'd'); join(c, x); join(c, y); join(d, y); join(d, old); join(d, x); join(c, old); join(c, y);
    expect(text(c)).toBe(text(d)); const s = await see(c, h); expect(await see(d, h)).toBe(s); expect(s).toBe(later >= 5 || amount >= 5 ? `${later}/5 PAGES${later >= 5 ? ' done' : ''}` : `${later}/20 PAGES`);
    const before = text(c); join(c, old); expect(text(c)).toBe(before); c.at = T('08', '13'); await c.tick(h, D('08'), later + 1); expect((await see(c, h)).split(' ')[0]).toBe(`${later + 1}/${s.split('/')[1]!.split(' ')[0]}`);
  });
});
