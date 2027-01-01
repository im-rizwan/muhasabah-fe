import type { Goal } from '@/api/routine';
import { Person } from '@/ledger/__testutils__/person';
import { all, D, join, page, sync, text, T } from '@/ledger/__testutils__/two';
/** The days from before they were on side by side: kept, and counted as they were. */
Person.before = true;
/** What two devices settled for the same day, and a day that is left out and comes back. Each was wrong once. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const goal = async (p: Person, id: string, kind = 'REACH', target = 100) => (await p.send<Goal>('POST', '/routine/goals', { kind, title: 'x', itemIds: [id], target, startDate: D('01') })).id;
const value = async (p: Person, g: string) => (await p.goals()).find((x) => x.id === g)!.value;
const read = async (p: Person, d: string, versesCount: number) => (await p.send<{ id: string }>('POST', '/tracking/quran', { date: D(d), surahNumber: 2, versesCount, quranActivityTypeId: 'RECITATION' })).id;
const V = (target: number) => ({ as: 'OWN', unit: 'VERSES', target });
const MIN = { as: 'OWN', unit: 'MINUTES', target: 10 };
const OUT = { as: 'OUT' };
const set = (p: Person, id: string, d: string, body: object) => p.send('PUT', `/routine/items/${id}/days/${D(d)}`, body);
const off = async (p: Person, v: string, d: string) => p.send('PUT', `/routine/switches/${(await p.calendar()).switches.find((s) => s.versionId === v)!.id}`, { endDate: D(d) });
const see = async (p: Person, h: string, d = '08') => { const c = await page(p, h, d); return c ? `${c.amount}/${c.target} ${c.span.unit}${c.kept ? ' done' : ''}${c.span.excused ? ' ex' : ''}` : 'out'; };
const setUp = async (travel: object = MIN, usual = 5) => { const p = await Person.make(T('08', '08')); const h = await p.habit({ kind: 'QURAN', name: 'Quran', unit: 'VERSES', target: usual }, D('01')); const g = await goal(p, h); const k = await goal(p, h, 'KEEP', 10); const r = await p.version(); await p.say(r, h, V(20), D('08')); const t = await p.version('TRAVEL', 'Travel'); await p.say(t, h, travel, D('08')); return { p, h, g, k, r, t }; };

describe('G1 left out and unticked, then another version', () => {
  it('5 ticked, Travel (left out) on, unticked, Ramadan 20 on: the day asks 20', async () => {
    const { p, h, r, t } = await setUp(OUT); await set(p, h, '08', { amount: 5 }); await p.turnOn(t, D('08'), D('10')); await set(p, h, '08', { amount: 0 }); expect(await see(p, h)).toBe('out');
    await p.turnOn(r, D('08'), D('20')); expect(await see(p, h)).toBe('0/20 VERSES');
  });
  it('control: never ticked', async () => {
    const { p, h, r, t } = await setUp(OUT); await p.turnOn(t, D('08'), D('10')); await p.turnOn(r, D('08'), D('20')); expect(await see(p, h)).toBe('0/20 VERSES');
  });
  it('the same with a log', async () => {
    const { p, h, r, t } = await setUp(OUT); const l = await read(p, '08', 5); await p.turnOn(t, D('08'), D('10')); await p.send('DELETE', `/tracking/quran/${l}`); await p.turnOn(r, D('08'), D('20')); expect(await see(p, h)).toBe('0/20 VERSES');
  });
  it('Travel says 10 minutes after all', async () => {
    const { p, h, t } = await setUp(OUT); await set(p, h, '08', { amount: 5 }); await p.turnOn(t, D('08'), D('10')); await set(p, h, '08', { amount: 0 }); await p.say(t, h, MIN, D('08')); expect([await see(p, h), await see(p, h, '09')]).toEqual(['0/10 MINUTES', '0/10 MINUTES']);
  });
});
describe('G2 left out, unticked and Undo, with another version planned after', () => {
  for (const [name, size] of [['20 verses', V(20)], ['minutes', MIN]] as const) it(`Ramadan of ${name} from the 11th`, async () => {
    const { p, h, r, t, g, k } = await setUp(OUT); await p.say(r, h, size, D('08')); await p.turnOn(r, D('11'), D('20')); await set(p, h, '08', { amount: 5 }); await p.turnOn(t, D('08'), D('10'));
    const was = [await see(p, h), await value(p, g), await value(p, k)]; expect(was).toEqual(['5/5 VERSES done ex', 5, 1]);
    await set(p, h, '08', { amount: 0 }); await set(p, h, '08', { amount: 5 }); expect([await see(p, h), await value(p, g), await value(p, k)]).toEqual(was);
  });
});
describe('G3 A ticks on while B, offline, turned Ramadan on over 3 of 5', () => {
  const run = async (first: number) => {
    const { p: a, h, r, k, g } = await setUp(); const b = await Person.make(T('08', '08'), 'b'); if (first) await set(a, h, '08', { amount: first }); join(b, all(a));
    a.at = T('08', '10'); await set(a, h, '08', { amount: 5 }); expect([await value(a, k), await value(a, g)]).toEqual([1, 5]);
    b.at = T('08', '11'); await b.turnOn(r, D('08'), D('20')); sync(a, b); sync(b, a); expect(text(a)).toBe(text(b)); return [await see(a, h), await value(a, k), await value(a, g)];
  };
  it('control: nothing was done before', async () => expect(await run(0)).toEqual(['5/5 VERSES done', 1, 5]));
  it('3 were done before', async () => expect(await run(3)).toEqual(['5/5 VERSES done', 1, 5]));
});
describe('G4 clocks apart', () => {
  it('3 ticked on B, its clock 5 minutes ahead; Ramadan 20 on on A; 2 read: stays 20', async () => {
    const { p: a, h, r } = await setUp(); const b = await Person.make(T('08', '08'), 'b'); join(b, all(a)); b.at = '2027-02-08T09:05:00.000Z'; await set(b, h, '08', { amount: 3 }); sync(a, b);
    a.at = '2027-02-08T09:02:00.000Z'; await a.turnOn(r, D('08'), D('20')); expect(await see(a, h)).toBe('3/20 VERSES'); await read(a, '08', 2); expect(await see(a, h)).toBe('5/20 VERSES');
  });
});
describe('G6 paused, and a past settled day', () => {
  it('unticked, paused, Ramadan on, resumed', async () => {
    const { p, h, r, t } = await setUp(); await set(p, h, '08', { amount: 5 }); await p.turnOn(t, D('08'), D('10')); await set(p, h, '08', { amount: 0 }); await p.send('POST', `/routine/items/${h}/pause`, { from: D('08') }); expect(await see(p, h)).toBe('out'); await p.turnOn(r, D('08'), D('20')); await p.send('POST', `/routine/items/${h}/resume`, { from: D('08') }); expect(await see(p, h)).toBe('0/20 VERSES');
  });
  it('a past day held at 0 or in part stays, whatever comes later', async () => {
    const { p, h, r, t } = await setUp(); await set(p, h, '08', { amount: 5 }); await p.turnOn(t, D('08'), D('20')); await set(p, h, '08', { amount: 0 }); const s = [await see(p, h)]; p.at = T('09');
    for (const f of [() => p.turnOn(r, D('09'), D('20')), () => off(p, r, '08'), () => p.say(t, h, OUT, D('09')), () => p.send('DELETE', `/routine/versions/${t}`, { from: D('09') }), () => p.send('PUT', `/routine/items/${h}/plan`, { from: D('09'), unit: 'PAGES', target: 2 }), () => p.send('POST', `/routine/items/${h}/archive`, { from: D('09') })]) { await f(); s.push(await see(p, h)); }
    expect(new Set(s)).toEqual(new Set(['0/5 VERSES']));
    await set(p, h, '08', { amount: 5 }); expect(await see(p, h)).toBe('5/5 VERSES done');
  });
});
void off;
