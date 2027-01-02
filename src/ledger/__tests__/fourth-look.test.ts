import type { Goal, RoutineCalendar } from '@/api/routine';
import { Person } from '@/ledger/__testutils__/person';
import { all, D, join, page, sizes, sync, text, T } from '../__testutils__/two';
/** The days from before they were on side by side: kept, and counted as they were. */
Person.before = true;
/** What a fourth independent look found: a version turned on in the middle of a day takes nothing from it, whatever it counts; a goal moved twice is moved once. Each was wrong once. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const goal = async (p: Person, id: string | string[], kind = 'REACH', target = 100, more = {}) => (await p.send<Goal>('POST', '/routine/goals', { kind, title: 'x', itemIds: [id].flat(), target, startDate: D('01'), ...more })).id;
const seen = async (p: Person, g: string) => (await p.goals()).find((x) => x.id === g)!;
const value = async (p: Person, g: string) => (await seen(p, g)).value;
const read = (p: Person, d: string, versesCount = 7) => p.send<{ id: string }>('POST', '/tracking/quran', { date: D(d), surahNumber: 1, versesCount, quranActivityTypeId: 'RECITATION' });
const VERSES = { kind: 'QURAN', unit: 'VERSES', target: 5 };
const MIN = { as: 'OWN', unit: 'MINUTES', target: 10 };
const set = (p: Person, id: string, d: string, body: object) => p.send('PUT', `/routine/items/${id}/days/${D(d)}`, body);

it('A1 logged 3 of 5 verses, Travel in minutes on, the circle pressed and pressed again: the log still counts', async () => {
  const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('01')); const g = await goal(p, h); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, MIN, D('08'));
  await read(p, '08', 3); await p.turnOn(v, D('08'), D('12')); expect(await value(p, g)).toBe(3);
  await set(p, h, '08', { amount: 2, raise: true }); expect(await value(p, g)).toBe(5);
  await set(p, h, '08', { amount: 0 }); expect(await value(p, g)).toBe(3);
});
it('A1b logged 3, ticked the rest, Travel on, unticked: the log still counts', async () => {
  const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('01')); const g = await goal(p, h); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, MIN, D('08'));
  await read(p, '08', 3); await set(p, h, '08', { amount: 2, raise: true }); await p.turnOn(v, D('08'), D('12')); expect(await value(p, g)).toBe(5);
  await set(p, h, '08', { amount: 0 }); expect(await value(p, g)).toBe(3);
});
it('A1c the same on a past day, unticked the day after', async () => {
  const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('01')); const g = await goal(p, h); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, MIN, D('08'));
  await read(p, '08', 3); await set(p, h, '08', { amount: 2, raise: true }); await p.turnOn(v, D('08'), D('12')); p.at = T('09');
  await set(p, h, '08', { amount: 0 }); expect(await value(p, g)).toBe(3);
});
it('A2 two devices: 20 ticked on one; the other, that has only a log, turns Travel on later: the tick stays', async () => {
  const a = await Person.make(T('08')); const h = await a.habit(VERSES, D('01')); const g = await goal(a, h); const v = await a.version('TRAVEL', 'Travel'); await a.say(v, h, MIN, D('08'));
  const b = await Person.make(T('08', '09'), 'b'); join(b, all(a));
  a.at = T('08', '10'); await a.tick(h, D('08'), 20);
  b.at = T('08', '11'); await read(b, '08', 7); await b.turnOn(v, D('08'), D('12'));
  sync(a, b); expect(text(a)).toBe(text(b)); expect(await value(a, g)).toBe(27);
});
it('A3 a list of three done, a version with another list of three turned on: it stays done', async () => {
  const step = (x: string) => ({ id: `step-${x}`, name: x, count: 1, refId: null });
  const p = await Person.make(T('08')); const h = await p.habit({ kind: 'DHIKR', name: 'Adhkar', unit: 'STEPS', target: 3, steps: ['a1', 'b1', 'c1'].map(step) }, D('01')); const g = await goal(p, h, 'KEEP', 10);
  const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, { as: 'OWN', unit: 'STEPS', target: 3, steps: ['x1', 'y1', 'z1'].map(step) }, D('08'));
  await set(p, h, '08', { steps: ['step-a1', 'step-b1', 'step-c1'] }); expect(await value(p, g)).toBe(1);
  await p.turnOn(v, D('08'), D('12')); expect(await value(p, g)).toBe(1); expect((await page(p, h, '08'))?.kept).toBe(true);
});
it('A3b 1 of 3 done, a list of 3 others', async () => {
  const step = (x: string) => ({ id: `step-${x}`, name: x, count: 1, refId: null });
  const p = await Person.make(T('08')); const h = await p.habit({ kind: 'DHIKR', name: 'Adhkar', unit: 'STEPS', target: 3, steps: ['a1', 'b1', 'c1'].map(step) }, D('01'));
  const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, { as: 'OWN', unit: 'STEPS', target: 2, steps: ['x1', 'y1'].map(step) }, D('08'));
  await set(p, h, '08', { steps: ['step-a1'] }); await p.turnOn(v, D('08'), D('12')); expect(await page(p, h, '08')).toMatchObject({ amount: 1, target: 3 });
});
describe.each([['the same number', 8, 8], ['all of them, fewer in the version', 8, 5], ['some of them, more in the version', 3, 12]])('A4 words of their own: %s', (_, done, target) => {
  it('8 glasses, and a version that says bottles', async () => {
    const p = await Person.make(T('08')); const h = await p.habit({ name: 'Water', unit: 'COUNT', word: 'glasses', target: 8 }, D('01')); const g = await goal(p, h);
    const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, { as: 'OWN', unit: 'COUNT', word: 'bottles', target }, D('08'));
    await p.tick(h, D('08'), done); expect(await value(p, g)).toBe(done); await p.turnOn(v, D('08'), D('12')); expect(await value(p, g)).toBe(done);
  });
});
it('A5 five pages ticked and a Quran log the same day, Travel says once a day: the pages stay in the goal', async () => {
  const p = await Person.make(T('08')); const h = await p.habit({ kind: 'QURAN', unit: 'PAGES', target: 5 }, D('01')); const g = await goal(p, h);
  const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, { as: 'OWN', unit: 'TIMES', target: 1 }, D('08'));
  await p.tick(h, D('08'), 5); await read(p, '08'); expect(await value(p, g)).toBe(5); await p.turnOn(v, D('08'), D('12')); expect(await value(p, g)).toBe(5);
});
it('A5b one kilometre logged, Travel says once a day', async () => {
  const p = await Person.make(T('08')); const h = await p.habit({ kind: 'MOVEMENT', name: 'Walk', unit: 'KM', target: 1 }, D('01')); const g = await goal(p, h);
  const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, { as: 'OWN', unit: 'TIMES', target: 1 }, D('08'));
  p.ledger.days.set(D('08'), { movement: [{ id: 'cmove000001', at: 1, changed: 1, activity: 'x', quantity: 1, unit: 'km' }] }); expect(await value(p, g)).toBe(1); await p.turnOn(v, D('08'), D('12')); expect(await value(p, g)).toBe(1);
});
const excuse = async (p: Person, from: string, to: string) => { p.at = T(from); const { excused } = await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D(from) }); p.at = T(to); await p.send('PUT', `/routine/excused/${excused.find((e) => e.endDate === null)!.id}`, { endDate: D(to) }); };
const moveEnd = (p: Person, g: string, d: string, movedFor: number) => p.send<Goal>('PUT', `/routine/goals/${g}`, { endDate: D(d), movedFor });
const edit = async (p: Person, g: string, more: object) => { const { title, endDate, target } = await seen(p, g); return p.send('PUT', `/routine/goals/${g}`, { title, endDate, target, ...more }); };
it('A6 the same move asked twice (the first was not answered): counted once', async () => {
  const p = await Person.make(T('01')); const h = await p.habit({}, D('01')); const g = await goal(p, h, 'REACH', 100, { endDate: D('20') });
  await excuse(p, '02', '04'); await moveEnd(p, g, '23', 3); await moveEnd(p, g, '23', 3); await excuse(p, '06', '07');
  expect(await seen(p, g)).toMatchObject({ endDate: D('23'), pausedDays: 2 });
});
it('A6b the same through a save that failed', async () => {
  const p = await Person.make(T('01')); const h = await p.habit({}, D('01')); const g = await goal(p, h, 'REACH', 100, { endDate: D('20') }); await excuse(p, '02', '04');
  const shelf = (p.ledger as unknown as { shelf: { save: unknown } }).shelf; const save = shelf.save; shelf.save = async () => { shelf.save = save; throw new Error('QuotaExceededError'); };
  await expect(moveEnd(p, g, '23', 3)).rejects.toThrow('Quota'); await moveEnd(p, g, '23', 3); await excuse(p, '06', '07');
  expect(await seen(p, g)).toMatchObject({ endDate: D('23'), pausedDays: 2 });
});
it('A7 its last day chosen anew here, moved on there: days that stood still later are offered', async () => {
  const a = await Person.make(T('01')); const h = await a.habit({}, D('01')); const g = await goal(a, h, 'REACH', 100, { endDate: D('20') }); await excuse(a, '02', '04'); await moveEnd(a, g, '23', 3); await excuse(a, '06', '07');
  const b = await Person.make(T('07', '10'), 'b'); join(b, all(a)); a.at = T('08'); b.at = T('08', '12');
  await edit(a, g, { endDate: D('20') }); await moveEnd(b, g, '25', 2); sync(a, b); expect(await seen(a, g)).toEqual(await seen(b, g)); const end = (await seen(a, g)).endDate;
  await excuse(a, '10', '12'); expect(await seen(a, g)).toMatchObject({ endDate: end, pausedDays: end === D('20') ? 5 : 3 });
});
it('A7b moved on one, a new title and target as the page sends them on the other, both ways round', async () => {
  for (const first of ['move', 'edit']) {
    const a = await Person.make(T('01')); const h = await a.habit({}, D('01')); const g = await goal(a, h, 'REACH', 100, { endDate: D('20') }); await excuse(a, '02', '04'); const b = await Person.make(T('04', '10'), 'b'); join(b, all(a));
    a.at = T('05', first === 'move' ? '09' : '12'); b.at = T('05', '10'); await moveEnd(a, g, '23', 3); await edit(b, g, { title: 'y', target: 80 }); sync(a, b); expect(text(a)).toBe(text(b));
    expect(await seen(a, g)).toMatchObject({ title: 'y', target: 80, endDate: D('23') }); expect(await seen(a, g)).not.toHaveProperty('pausedDays');
  }
});
it('A7c moved on both, renamed on one in between, more excused days: nothing is offered twice', async () => {
  const a = await Person.make(T('01')); const h = await a.habit({}, D('01')); const g = await goal(a, h, 'REACH', 100, { endDate: D('20') }); await excuse(a, '02', '04'); await moveEnd(a, g, '23', 3); await excuse(a, '06', '07');
  const b = await Person.make(T('07', '10'), 'b'); join(b, all(a)); a.at = T('08'); b.at = T('08', '12');
  await edit(a, g, { title: 'y' }); await moveEnd(b, g, '25', 2); sync(a, b); expect(text(a)).toBe(text(b));
  expect(await seen(a, g)).toMatchObject({ title: 'y', endDate: D('25') });
});
it('A9 the log is taken away: the day keeps its size, and counts as no day with something on it', async () => {
  const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('08')); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, MIN, D('08')); const log = await read(p, '08'); await p.turnOn(v, D('08'), D('12'));
  await p.send('DELETE', `/tracking/quran/${log.id}`); expect(await sizes(p, h, '08', '09')).toBe('5 10');
  expect(await p.send('GET', '/tracking/summary/first-day')).toEqual({ date: null });
});
it('A10 after a zero tick, minutes are ticked on the day the version is on', async () => {
  const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('08')); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, MIN, D('08')); await read(p, '08', 1); await p.turnOn(v, D('08'), D('12'));
  expect(await sizes(p, h, '08', '09')).toBe('5 10');
});
it('A5c five verses logged and nothing ticked, Travel says once a day: the verses stay in the goal', async () => {
  const p = await Person.make(T('08')); const h = await p.habit(VERSES, D('01')); const g = await goal(p, h); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, h, { as: 'OWN', unit: 'TIMES', target: 1 }, D('08'));
  await read(p, '08', 5); await p.turnOn(v, D('08'), D('12')); expect(await value(p, g)).toBe(5);
});
