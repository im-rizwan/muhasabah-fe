import type { Goal, RoutineCalendar } from '@/api/routine';
import { whenOn, nextOf } from '@/features/routine/versions';
import { Person } from '@/ledger/__testutils__/person';
import { all, D, join, OWN, sizes, sync, T } from '../__testutils__/two';
/** What a third independent look found (excused days, versions made twice, what was done before the day got another size). Each was wrong once. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const goal = async (p: Person, id: string, kind = 'REACH', target = 100, start = D('08')) => (await p.send<Goal>('POST', '/routine/goals', { kind, title: 'x', itemIds: [id], target, startDate: start })).id;
const value = async (p: Person, g: string) => (await p.goals()).find((x) => x.id === g)!.value;
const kept = async (p: Person, id: string, a: string, b: string) => (await p.insights(D(a), D(b), D(b))).routine?.items.find((i) => i.id === id)?.keptDays.map((d) => d.slice(8)).join(' ') ?? '';

describe('X excused, one device', () => {
  const put = (p: Person, id: string, b: object) => p.send<RoutineCalendar>('PUT', `/routine/excused/${id}`, b);
  // 8 to 12, then on again, said to have begun on 12
  const two = async () => {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('01'));
    const x = (await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('08') })).excused[0]!;
    p.at = T('12'); await put(p, x.id, { endDate: D('12') });
    p.at = T('14'); const y = (await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('12') })).excused.find((e) => e.id !== x.id)!;
    return { p, read, x, y };
  };
  it('X1 changing the last day of an earlier stretch leaves the one that is on alone', async () => {
    const { p, read, x } = await two(); expect(await sizes(p, read, '08', '15')).toBe('ex ex ex ex ex ex ex ex');
    await put(p, x.id, { endDate: D('11') });
    expect(await sizes(p, read, '08', '15')).toBe('ex ex ex ex ex ex ex ex');
  });
  it('X2 removing the earlier stretch leaves the one that is on alone', async () => {
    const { p, read, x } = await two(); await put(p, x.id, { endDate: D('07') });
    expect(await sizes(p, read, '08', '15')).toBe('5 5 5 5 ex ex ex ex');
  });
  it('X3 removing the earlier stretch and Undo: as it was', async () => {
    const { p, read, x } = await two(); const was = await p.calendar(); await put(p, x.id, { endDate: D('07') }); await put(p, x.id, { endDate: D('12') });
    expect(await sizes(p, read, '08', '15')).toBe('ex ex ex ex ex ex ex ex'); expect((await p.calendar()).excused).toEqual(was.excused);
  });
  it('X4 taking off the new one ("by mistake") keeps the earlier one', async () => {
    const { p, read, y } = await two(); await put(p, y.id, { endDate: D('11') });
    expect(await sizes(p, read, '08', '15')).toBe('ex ex ex ex ex 5 5 5');
  });
  it('X5 two devices, overlapping stretches both over: removing one and Undo', async () => {
    const a = await Person.make(T('01')); const read = await a.habit({}, D('01')); const b = await Person.make(T('01', '10'), 'b'); join(b, all(a));
    a.at = T('08'); b.at = T('10');
    const x = (await a.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('08') })).excused[0]!; a.at = T('11'); await put(a, x.id, { endDate: D('11') });
    const y = (await b.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('10') })).excused[0]!; b.at = T('14'); await put(b, y.id, { endDate: D('14') });
    sync(a, b); a.at = T('16'); expect(await sizes(a, read, '08', '15')).toBe('ex ex ex ex ex ex ex 5');
    await put(a, x.id, { endDate: D('07') }); await put(a, x.id, { endDate: D('11') });
    expect(await sizes(a, read, '08', '15')).toBe('ex ex ex ex ex ex ex 5');
  });
});

describe('U what was done today, then a version turned on or ended today', () => {
  it('U1 pages read, then Travel in minutes turned on: the goal in pages', async () => {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('08')); const g = await goal(p, read);
    await p.tick(read, D('08'), 20); const v = await p.version('TRAVEL', 'Travel'); await p.say(v, read, { as: 'OWN', unit: 'MINUTES', target: 10 }, D('08'));
    const was = { v: await value(p, g), k: await kept(p, read, '08', '08') }; await p.turnOn(v, D('08'), D('12'));
    expect({ v: await value(p, g), k: await kept(p, read, '08', '08') }).toEqual(was);
  });
  it('U2 kept at 5 pages, then Ramadan with 20 turned on: days kept', async () => {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('08')); const g = await goal(p, read, 'KEEP', 10);
    await p.tick(read, D('08'), 5); const v = await p.version(); await p.say(v, read, OWN(20), D('08'));
    const was = { v: await value(p, g), k: await kept(p, read, '08', '08') }; await p.turnOn(v, D('08'), D('12'));
    expect({ v: await value(p, g), k: await kept(p, read, '08', '08') }).toEqual(was);
  });
  it('U3 one page in a hard week, back to 5 as usual the same day: days kept', async () => {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('08')); const g = await goal(p, read, 'KEEP', 10);
    const v = await p.version('HARD', 'A hard week'); await p.say(v, read, OWN(1), D('08')); await p.turnOn(v, D('08'), D('14')); p.at = T('10'); await p.tick(read, D('10'), 1);
    const was = { v: await value(p, g), k: await kept(p, read, '08', '10') };
    await p.send('PUT', `/routine/switches/${(await p.calendar()).switches[0]!.id}`, { endDate: D('09') });
    expect({ v: await value(p, g), k: await kept(p, read, '08', '10') }).toEqual(was);
  });
  it('U4 two devices: pages ticked where Travel (minutes, turned on elsewhere) was not known', async () => {
    const a = await Person.make(T('08')); const read = await a.habit({}, D('08')); const g = await goal(a, read); const v = await a.version('TRAVEL', 'Travel'); await a.say(v, read, { as: 'OWN', unit: 'MINUTES', target: 10 }, D('08'));
    const b = await Person.make(T('08', '10'), 'b'); join(b, all(a)); a.at = T('09'); b.at = T('10');
    await a.turnOn(v, D('09'), D('14')); await b.tick(read, D('10'), 20); const was = await value(b, g); sync(a, b);
    expect({ v: await value(b, g), k: await kept(b, read, '08', '10') }).toEqual({ v: was, k: '10' });
  });
  it('U5 two devices: ticked here on a day it was paused from there (nothing with versions)', async () => {
    const a = await Person.make(T('08')); const read = await a.habit({}, D('08')); const g = await goal(a, read);
    const b = await Person.make(T('08', '10'), 'b'); join(b, all(a)); a.at = T('10'); b.at = T('10', '12');
    await a.send('POST', `/routine/items/${read}/pause`, { from: D('10') }); await b.tick(read, D('10'), 20); const was = await value(b, g); sync(a, b);
    expect({ v: await value(b, g), k: await kept(b, read, '08', '10') }).toEqual({ v: was, k: '10' });
  });
});

describe('R the same kind of version on two devices', () => {
  it('R1 past days keep the size when the other Ramadan, made later, says something else of the habit', async () => {
    const a = await Person.make(T('01')); const read = await a.habit({}, D('01')); const b = await Person.make(T('01', '10'), 'b'); join(b, all(a));
    a.at = T('03'); const x = await a.version(); await a.say(x, read, OWN(20), D('03')); await a.turnOn(x, D('03'), D('20'));
    b.at = T('08'); const y = await b.version(); await b.say(y, read, OWN(10), D('08')); await b.turnOn(y, D('08'), D('20'));
    a.at = b.at = T('09'); const was = await sizes(a, read, '01', '07'); sync(a, b);
    expect(await sizes(a, read, '01', '07')).toBe(was);
  });
  const folded = async () => { // b's Ramadan reached a, a's hasn't reached b yet
    const a = await Person.make(T('03')); const read = await a.habit({}, D('01')); const b = await Person.make(T('03', '10'), 'b'); join(b, all(a));
    const x = await a.version(); const y = await b.version(); join(a, all(b)); return { a, b, read, x, y };
  };
  it('R2 what is said in the other one before it is known there that it became the first', async () => {
    const { a, b, read, y } = await folded(); b.at = T('04'); await b.say(y, read, OWN(20), D('04')); const t = await b.habit({ name: 'Tarawih', unit: 'TIMES', target: 1, onlyIn: y }, D('04')); await b.turnOn(y, D('04'), D('10'));
    expect(await sizes(b, read, '04', '05')).toBe('20 20'); sync(a, b);
    expect({ read: await sizes(b, read, '04', '05'), tarawih: await sizes(b, t, '04', '05') }).toEqual({ read: '20 20', tarawih: '1 1' });
  });
  it('R4 a Ramadan removed by the older app, a new one made: old days stay', async () => {
    const p = await Person.make(T('01')); const read = await p.habit({}, D('01')); const x = await p.version(); await p.say(x, read, OWN(20), D('01')); await p.turnOn(x, D('01'), D('05'));
    p.at = T('08'); await p.send('DELETE', `/routine/versions/${x}`, { from: D('08') });
    const { removed: _r, ...old } = p.ledger.versions.any(x)!; p.ledger.receive(`version/${x}`, old); // as the older app wrote it
    p.at = T('10'); const y = await p.version(); await p.say(y, read, OWN(2), D('10')); const was = await sizes(p, read, '01', '10');
    join(p, new Map()); expect(await sizes(p, read, '01', '10')).toBe(was);
  });
  it('R5 removed by the older app here, turned on there', async () => {
    const a = await Person.make(T('03')); const read = await a.habit({}, D('01')); const x = await a.version('TRAVEL', 'Travel'); await a.say(x, read, OWN(20), D('03')); const b = await Person.make(T('03', '10'), 'b'); join(b, all(a));
    b.at = T('04'); await b.turnOn(x, D('04'), D('28')); a.at = T('05'); await a.send('DELETE', `/routine/versions/${x}`, { from: D('05') });
    const { removed: _r, ...old } = a.ledger.versions.any(x)!; a.ledger.receive(`version/${x}`, old); sync(a, b);
    expect(await sizes(a, read, '10', '10')).toBe('5');
  });
});

describe('W words', () => {
  it('W1 a version still ahead and wholly covered: the other is not on yet', async () => {
    const p = await Person.make(T('08')); const r = await p.version('HARD', 'A hard week'); const t = await p.version('TRAVEL', 'Travel');
    await p.turnOn(r, D('10'), D('12')); await p.turnOn(t, D('09'), D('20')); const c = await p.calendar();
    expect(whenOn(c, nextOf(c, r, D('08')), D('08'))).not.toBe('Travel is on in its place');
  });
});
