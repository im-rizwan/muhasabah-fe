import type { Goal } from '@/api/routine';
import { Person } from '@/ledger/__testutils__/person';
import { boxesOf } from '@/ledger/sync';
import { merged, plainText } from '@/ledger/merge';
import { all, D, join, OWN, page, sync, text, T } from '@/ledger/__testutils__/two';
/** What a fifth independent look found when a version changes twice in a day, or on two devices at once. Each was wrong once. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const goal = async (p: Person, id: string, kind = 'REACH', target = 100, more = {}) => (await p.send<Goal>('POST', '/routine/goals', { kind, title: 'x', itemIds: [id], target, startDate: D('01'), ...more })).id;
const seen = async (p: Person, g: string) => (await p.goals()).find((x) => x.id === g)!;
const value = async (p: Person, g: string) => (await seen(p, g)).value;
const read = (p: Person, d: string, versesCount = 7) => p.send<{ id: string }>('POST', '/tracking/quran', { date: D(d), surahNumber: 2, versesCount, quranActivityTypeId: 'RECITATION' });
const VERSES = { kind: 'QURAN', name: 'Quran', unit: 'VERSES', target: 5 };
const MIN = { as: 'OWN', unit: 'MINUTES', target: 10 };
const set = (p: Person, id: string, d: string, body: object) => p.send('PUT', `/routine/items/${id}/days/${D(d)}`, body);
const rowId = async (p: Person, v: string) => (await p.calendar()).switches.find((s) => s.versionId === v)!.id;
const off = async (p: Person, v: string, d: string) => p.send('PUT', `/routine/switches/${await rowId(p, v)}`, { endDate: D(d) });

describe('E1 a size held in the morning comes back when the day asks more by now', () => {
  const setUp = async () => { const p = await Person.make(T('08')); const h = await p.habit({}, D('01')); const g = await goal(p, h, 'KEEP', 10); const t = await p.version('TRAVEL', 'Travel'); await p.say(t, h, MIN, D('08')); const r = await p.version(); await p.say(r, h, OWN(20), D('08')); return { p, h, g, t, r }; };
  it('control: 3 of 5, Ramadan 20 on, 3 more: 6 of 20', async () => {
    const { p, h, r } = await setUp(); await set(p, h, '08', { amount: 3 }); await p.turnOn(r, D('08'), D('20')); await set(p, h, '08', { amount: 6, raise: true });
    expect(await page(p, h, '08')).toMatchObject({ amount: 6, target: 20, kept: false });
  });
  it('3 of 5, Travel on and off again, Ramadan 20 on, 3 more', async () => {
    const { p, h, t, r } = await setUp(); await set(p, h, '08', { amount: 3 }); await p.turnOn(t, D('08'), D('12')); await off(p, t, '07'); await p.turnOn(r, D('08'), D('20'));
    expect(await page(p, h, '08')).toMatchObject({ amount: 3, target: 20, kept: false });
    await set(p, h, '08', { amount: 6, raise: true }); expect(await page(p, h, '08')).toMatchObject({ amount: 6, target: 20, kept: false });
  });
  it('3 of 5, Travel on, then Ramadan 20 on over it, 3 more', async () => {
    const { p, h, t, r } = await setUp(); await set(p, h, '08', { amount: 3 }); await p.turnOn(t, D('08'), D('12')); await p.turnOn(r, D('08'), D('20'));
    expect(await page(p, h, '08')).toMatchObject({ amount: 3, target: 20 });
    await set(p, h, '08', { amount: 6, raise: true }); expect(await page(p, h, '08')).toMatchObject({ amount: 6, target: 20, kept: false });
  });
  it('taken out of the routine and Undo, then Ramadan 20 on, 3 more', async () => {
    const { p, h, r } = await setUp(); await set(p, h, '08', { amount: 3 }); await p.send('POST', `/routine/items/${h}/archive`, { from: D('08') }); await p.send('POST', `/routine/items/${h}/unarchive`, { from: D('08') }); await p.turnOn(r, D('08'), D('20'));
    await set(p, h, '08', { amount: 6, raise: true }); expect(await page(p, h, '08')).toMatchObject({ amount: 6, target: 20, kept: false });
  });
  it('5 of 5, Ramadan 20 on, unticked (0 of 20), counted up to 6', async () => {
    const { p, h, r } = await setUp(); await set(p, h, '08', { amount: 5 }); await p.turnOn(r, D('08'), D('20')); expect(await page(p, h, '08')).toMatchObject({ amount: 5, target: 5 });
    await set(p, h, '08', { amount: 0 }); expect(await page(p, h, '08')).toMatchObject({ amount: 0, target: 20 });
    await set(p, h, '08', { amount: 3, raise: true }); expect(await page(p, h, '08')).toMatchObject({ amount: 3, target: 20 });
    await set(p, h, '08', { amount: 6, raise: true }); expect(await page(p, h, '08')).toMatchObject({ amount: 6, target: 20, kept: false });
  });
});
describe('E2 a held size hides what the tick itself says', () => {
  it('log, Travel in minutes on, log deleted, 10 minutes ticked; the other device, offline, has Ramadan (left out) on', async () => {
    const a = await Person.make(T('08', '08')); const h = await a.habit(VERSES, D('01')); const t = await a.version('TRAVEL', 'Travel'); await a.say(t, h, MIN, D('08')); const r = await a.version(); await a.say(r, h, { as: 'OUT' }, D('08')); const g = await goal(a, h, 'KEEP', 10);
    const b = await Person.make(T('08', '08'), 'b'); join(b, all(a));
    a.at = T('08', '09'); const log = await read(a, '08', 3); await a.turnOn(t, D('08'), D('12')); await a.send('DELETE', `/tracking/quran/${log.id}`); await set(a, h, '08', { amount: 10 });
    expect(await page(a, h, '08')).toMatchObject({ amount: 10, target: 10, kept: true }); expect(await value(a, g)).toBe(1);
    b.at = T('08', '11'); await b.turnOn(r, D('08'), D('12')); sync(a, b); expect(text(a)).toBe(text(b));
    expect(await value(a, g)).toBe(1);
  });
  it('control: the same without the log first', async () => {
    const a = await Person.make(T('08', '08')); const h = await a.habit(VERSES, D('01')); const t = await a.version('TRAVEL', 'Travel'); await a.say(t, h, MIN, D('08')); const r = await a.version(); await a.say(r, h, { as: 'OUT' }, D('08')); const g = await goal(a, h, 'KEEP', 10);
    const b = await Person.make(T('08', '08'), 'b'); join(b, all(a));
    a.at = T('08', '09'); await a.turnOn(t, D('08'), D('12')); await set(a, h, '08', { amount: 10 });
    b.at = T('08', '11'); await b.turnOn(r, D('08'), D('12')); sync(a, b); expect(await value(a, g)).toBe(1);
  });
  it('5 pages ticked on A; B, offline, had Travel on, 10 minutes ticked, then Ramadan (left out) on: A’s total', async () => {
    const a = await Person.make(T('08', '08')); const h = await a.habit({}, D('01')); const t = await a.version('TRAVEL', 'Travel'); await a.say(t, h, MIN, D('08')); const r = await a.version(); await a.say(r, h, { as: 'OUT' }, D('08')); const g = await goal(a, h); const k = await goal(a, h, 'KEEP', 10);
    const b = await Person.make(T('08', '08'), 'b'); join(b, all(a));
    b.at = T('08', '09'); await b.turnOn(t, D('08'), D('12')); await set(b, h, '08', { amount: 10 });
    a.at = T('08', '10'); await set(a, h, '08', { amount: 5 }); expect([await value(a, g), await value(a, k)]).toEqual([5, 1]);
    b.at = T('08', '11'); await b.turnOn(r, D('08'), D('12')); expect(await value(b, k)).toBe(1); sync(a, b); expect(text(a)).toBe(text(b));
    expect([await value(a, g), await value(a, k)]).toEqual([5, 1]);
  });
});
describe('E3 paused', () => {
  it('7 verses logged, paused from today', async () => {
    const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('01')); const g = await goal(p, h); await read(p, '08'); await p.send('POST', `/routine/items/${h}/pause`, { from: D('08') }); expect(await value(p, g)).toBe(7);
  });
});
describe('E4 goals moved', () => {
  it('moved, days edited, Undo: the same', async () => {
    const p = await Person.make(T('01')); const h = await p.habit({}, D('01')); const g = await goal(p, h, 'KEEP', 5, { endDate: D('20') }); await p.send('POST', '/routine/excused', { startDate: D('02') }); p.at = T('05'); const c = await p.calendar(); await p.send('PUT', `/routine/excused/${c.excused[0]!.id}`, { endDate: D('04') });
    const rec = JSON.stringify(p.ledger.goals.get(g)); await p.send('PUT', `/routine/goals/${g}`, { endDate: D('23'), movedFor: 3 }); expect(JSON.stringify(p.ledger.goals.get(g))).toBe(rec); const was = await seen(p, g);
    await p.send('PUT', `/routine/goals/${g}`, { title: 'x', target: 5, endDate: D('28') }); expect((await seen(p, g)).endDate).toBe(D('28')); await p.send('PUT', `/routine/goals/${g}`, { title: 'x', target: 5, endDate: D('23') }); expect(await seen(p, g)).toEqual(was);
    await p.send('PUT', `/routine/goals/${g}`, { title: 'x', target: 5, endDate: null }); await p.send('PUT', `/routine/goals/${g}`, { title: 'x', target: 5, endDate: D('23') }); expect(await seen(p, g)).toEqual(was);
  });
});

describe('E5 lists', () => {
  const step = (x: string) => ({ id: `step-${x}`, name: x, count: 1, refId: null });
  const LIST = (...xs: string[]) => ({ unit: 'STEPS', target: xs.length, steps: xs.map(step) });
  it('b of (a b c), Travel (a x) on, b unticked, then a ticked: the list on the page stays (a x)', async () => {
    const p = await Person.make(T('08')); const h = await p.habit({ kind: 'DHIKR', name: 'Adhkar', ...LIST('a', 'b', 'c') }, D('01')); const t = await p.version('TRAVEL', 'Travel'); await p.say(t, h, { as: 'OWN', ...LIST('a', 'x') }, D('08'));
    await set(p, h, '08', { steps: ['step-b'] }); await p.turnOn(t, D('08'), D('12')); expect((await page(p, h, '08'))!.span.steps.map((s) => s.name)).toEqual(['a', 'b', 'c']);
    await set(p, h, '08', { steps: [] }); expect((await page(p, h, '08'))!.span.steps.map((s) => s.name)).toEqual(['a', 'x']);
    await set(p, h, '08', { steps: ['step-a'], raise: true }); expect((await page(p, h, '08'))!.span.steps.map((s) => s.name)).toEqual(['a', 'x']);
    await set(p, h, '08', { steps: ['step-a', 'step-x'], raise: true }); expect(await page(p, h, '08')).toMatchObject({ amount: 2, target: 2, kept: true });
  });
});
describe('E6 boxes', () => {
  it('a day with many held lists is the same again out of its boxes, whatever their order', () => {
    const plan = { unit: 'STEPS', target: 20, days: [0], prayers: [], steps: Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, name: 'سبحان الله '.repeat(6), count: 1, refId: null })) };
    const day = { sizes: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`h${String(i).padStart(2, '0')}`, { plan, changed: i + 1 }])), ticks: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`h${String(i).padStart(2, '0')}`, { unit: 'STEPS', amount: 0, steps: ['s1'], changed: i + 1 }])) };
    const boxes = boxesOf('day/2027-02-08', day).map(([, c]) => c); expect(boxes.length).toBeGreaterThan(1);
    for (const order of [boxes, [...boxes].reverse()]) expect(plainText(order.reduce((a, b) => merged(a, b), {}))).toBe(plainText(day));
  });
});

describe('E7 the same with what is only logged', () => {
  it('3 of 5 verses, Travel in minutes, then Ramadan 20 verses, 2 more read: 5 of 20', async () => {
    const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('01')); const g = await goal(p, h, 'KEEP', 10); const t = await p.version('TRAVEL', 'Travel'); await p.say(t, h, MIN, D('08')); const r = await p.version(); await p.say(r, h, { as: 'OWN', unit: 'VERSES', target: 20 }, D('08'));
    await read(p, '08', 3); await p.turnOn(t, D('08'), D('12')); await p.turnOn(r, D('08'), D('20')); expect(await page(p, h, '08')).toMatchObject({ amount: 3, target: 20 });
    await read(p, '08', 2); expect(await page(p, h, '08')).toMatchObject({ amount: 5, target: 20, kept: false }); expect(await value(p, g)).toBe(0);
  });
});
