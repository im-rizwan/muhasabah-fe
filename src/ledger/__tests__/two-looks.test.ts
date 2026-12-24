import type { Goal, RoutineCalendar } from '@/api/routine';
import { creditDay, spanOn } from '@/features/routine/credit';
import { nextOf, versionOn, whenOn, without } from '@/features/routine/versions';
import { eachDay } from '@/features/rhythm/dates';
import { merged } from '@/ledger/merge';
import { settle } from '@/ledger/settle';
import { Person } from '@/ledger/__testutils__/person';

/** What a second independent look found by trying to break versions, excused days and habits so many times a week, on one device and on two. Each was wrong once. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
// 2027-02-08 is a Monday
const T = (d: string, h = '09') => `2027-02-${d}T${h}:00:00.000Z`;
const D = (d: string) => `2027-02-${d}`;
const OWN = (target: number, more = {}) => ({ as: 'OWN', unit: 'PAGES', target, ...more });
const gym = { name: 'Gym', unit: 'TIMES', target: 1, perWeek: 5 };
const sizes = async (p: Person, id: string, a: string, b: string) => { const i = await p.item(id); return eachDay(D(a), D(b)).map((d) => { const s = spanOn(i, d); return s ? (s.excused ? 'ex' : s.target) : 'out'; }).join(' '); };
const all = (p: Person) => new Map(p.ledger.names().map((n) => [n, JSON.parse(JSON.stringify(p.ledger.record(n)!)) as object]));
const join = (to: Person, from: Map<string, object>) => { for (const [n, r] of from) to.ledger.receive(n, to.ledger.record(n) ? merged(to.ledger.record(n)!, r) : r); settle(to.ledger, []); };
const sync = (a: Person, b: Person) => { const [x, y] = [all(a), all(b)]; join(a, y); join(b, x); };
const asked = async (p: Person, id: string, today: string) => ((await p.insights(D('08'), D('14'), D(today))).routine!.items.find((i) => i.id === id)?.askedDays ?? []).map((d) => d.slice(8)).join(' ');

describe('A. weekly habit: past days change when the rest of the week shrinks', () => {
  const start = async () => { const p = await Person.make(T('08')); const id = await p.habit(gym, D('08')); p.at = T('12'); return { p, id, was: await asked(p, id, '12') }; };
  it('A1 leaving it out from Friday in a version', async () => {
    const { p, id, was } = await start();
    const v = await p.version('TRAVEL', 'Travel'); await p.say(v, id, { as: 'OUT' }, D('12')); await p.turnOn(v, D('12'), D('20'));
    expect(await asked(p, id, '12')).toBe(was);
  });
  it('A2 excused from Friday on', async () => {
    const { p, id, was } = await start();
    await p.send('POST', '/routine/excused', { startDate: D('12') });
    expect(await asked(p, id, '12')).toBe(was);
  });
  it('A3 paused from Friday on', async () => {
    const { p, id, was } = await start();
    await p.send('POST', `/routine/items/${id}/pause`, { from: D('12') });
    expect(await asked(p, id, '12')).toBe(was);
  });
  it('A4 three a week, one done, excused on Friday: is anything newly missed?', async () => {
    const p = await Person.make(T('08')); const id = await p.habit({ ...gym, perWeek: 3 }, D('08')); await p.tick(id, D('08')); p.at = T('12');
    const was = await asked(p, id, '12');
    await p.send('POST', '/routine/excused', { startDate: D('12') });
    expect(await asked(p, id, '12')).toBe(was);
  });
});

describe('B. two devices', () => {
  const pair = async () => { const a = await Person.make(T('03')); const read = await a.habit({}, D('03')); const v = await a.version('TRAVEL', 'Travel'); await a.say(v, read, OWN(20), D('03')); const b = await Person.make(T('03'), 'b'); join(b, all(a)); return { a, b, read, v }; };
  it('B1 turned on here, version removed there: is it on with nothing to show or stop it?', async () => {
    const { a, b, read, v } = await pair();
    a.at = T('09'); await a.turnOn(v, D('09'), D('28'));
    b.at = T('10'); await b.send('DELETE', `/routine/versions/${v}`, { from: D('10') });
    sync(a, b);
    const c = await a.calendar();
    expect({ shown: versionOn(c, D('12'))?.version.name ?? 'none', size: await sizes(a, read, '12', '12') }).toEqual({ shown: 'none', size: '5' });
  });
  it('B2 changed on a device that did not know it was on: past days keep their size', async () => {
    const { a, b, read, v } = await pair();
    a.at = T('04'); await a.turnOn(v, D('04'), D('20'));
    b.at = T('10'); await b.say(v, read, OWN(2), D('10'));
    a.at = T('10'); const was = await sizes(a, read, '03', '09');
    sync(a, b);
    expect(await sizes(a, read, '03', '09')).toBe(was);
  });
  it('B3 Ramadan made on both', async () => {
    const a = await Person.make(T('03')); const b = await Person.make(T('03', '10'), 'b');
    await a.version(); await b.version(); sync(a, b);
    expect((await a.calendar()).versions.map((x) => x.name)).toEqual(['Ramadan']);
  });
  it('B3 Ramadan made, filled and turned on on both: one, with what each said and the days of both', async () => {
    const { a, b, read } = await pair(); a.at = T('04'); b.at = T('04', '10');
    const [x, y] = [await a.version(), await b.version()];
    await a.say(x, read, OWN(20), D('04')); const walk = await b.habit({ name: 'Walk', unit: 'TIMES', target: 1 }, D('04')); await b.say(y, walk, { as: 'OUT' }, D('04'));
    await a.turnOn(x, D('05'), D('06')); await b.turnOn(y, D('08'), D('09')); sync(a, b);
    for (const p of [a, b]) {
      expect((await p.calendar()).versions.filter((r) => r.kind === 'RAMADAN')).toHaveLength(1);
      expect(await sizes(p, read, '04', '10')).toBe('5 20 20 5 20 20 5');
      expect(await sizes(p, walk, '04', '10')).toBe('1 out out 1 out out 1');
    }
  });
  it('B4 same version turned on twice: what the page says it goes back to', async () => {
    const { a, b, v } = await pair();
    a.at = T('04'); await a.turnOn(v, D('04'), D('10')); b.at = T('04', '12'); await b.turnOn(v, D('04'), D('10')); sync(a, b);
    a.at = T('05'); const c = await a.calendar();
    expect(without(c, nextOf(c, v, D('05'))!, D('05'))).toBeNull();
  });
  it('B5 excused on both, last day chosen, then an earlier one', async () => {
    const { a, b, read } = await pair();
    a.at = T('08'); const x = (await a.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('08') })).excused[0]!;
    b.at = T('09'); await b.send('POST', '/routine/excused', { startDate: D('09') }); sync(a, b);
    a.at = T('10'); await a.send('PUT', `/routine/excused/${x.id}`, { endDate: D('15') }); await a.send('PUT', `/routine/excused/${x.id}`, { endDate: D('10') });
    expect(await sizes(a, read, '10', '13')).toBe('ex 5 5 5');
  });
});

describe('C. what was done today still counts', () => {
  it('C1 a goal and Rhythm keep pages read before a version leaves the habit out today', async () => {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('08'));
    const g = await p.send<Goal>('POST', '/routine/goals', { kind: 'REACH', title: 'x', itemIds: [read], target: 100, startDate: D('08') });
    await p.tick(read, D('08'), 20); const before = (await p.goals()).find((x) => x.id === g.id)!.value;
    const v = await p.version('TRAVEL', 'Travel'); await p.say(v, read, { as: 'OUT' }, D('08')); await p.turnOn(v, D('08'), D('12'));
    const row = (await p.insights(D('08'), D('08'), D('08'))).routine?.items.find((i) => i.id === read);
    expect({ before, now: (await p.goals()).find((x) => x.id === g.id)!.value, kept: row?.keptDays, today: !!creditDay(await p.item(read), D('08'), await p.day(D('08'))) }).toEqual({ before: 20, now: 20, kept: [D('08')], today: true });
  });
  it('C2 something only in a version, done today, then back to usual today', async () => {
    const p = await Person.make(T('08')); const v = await p.version(); await p.turnOn(v, D('08'), D('20'));
    const t = await p.habit({ name: 'Tarawih', unit: 'TIMES', target: 1, onlyIn: v }, D('08'));
    p.at = T('10'); await p.tick(t, D('10'));
    const s = (await p.calendar()).switches[0]!; await p.send('PUT', `/routine/switches/${s.id}`, { endDate: D('09') });
    expect((await p.insights(D('08'), D('10'), D('10'))).routine?.items.find((i) => i.id === t)?.keptDays).toEqual([D('10')]);
  });
});

describe('D. words', () => {
  it('D1 "On until" when another, turned on later, takes over before', async () => {
    const p = await Person.make(T('08')); const r = await p.version(); const t = await p.version('TRAVEL', 'Travel');
    await p.turnOn(r, D('08'), D('20')); await p.turnOn(t, D('12'), D('25')); const c = await p.calendar();
    expect(whenOn(c, nextOf(c, r, D('08')), D('08'))).not.toContain('20');
  });
  it('D2 "Back after" when a third is on by then', async () => {
    const p = await Person.make(T('08')); const r = await p.version(); const t = await p.version('TRAVEL', 'Travel'); const h = await p.version('HARD', 'A hard week');
    await p.turnOn(r, D('08'), D('28')); await p.turnOn(h, D('08'), D('20')); await p.turnOn(t, D('08'), D('10')); const c = await p.calendar();
    expect(whenOn(c, nextOf(c, r, D('08')), D('08'))).not.toContain('Back after Travel');
  });
});

describe('E. others', () => {
  it('E1 a past day of a weekly habit since taken out agrees with Rhythm', async () => {
    const p = await Person.make(T('08')); const id = await p.habit({ ...gym, perWeek: 2 }, D('08')); await p.tick(id, D('08')); p.at = T('15');
    await p.send('POST', `/routine/items/${id}/archive`, { from: D('15') });
    const rh = await asked(p, id, '15'); const page: string[] = [];
    for (const d of eachDay(D('08'), D('14'))) if (creditDay(await p.item(id), d, await p.day(d))?.planned) page.push(d.slice(8));
    expect(page.join(' ')).toBe(rh);
  });
  it('E2 only in Ramadan, taken out, Undo: still only there', async () => {
    const p = await Person.make(T('08')); const v = await p.version(); await p.turnOn(v, D('08'), D('12'));
    const t = await p.habit({ name: 'Tarawih', unit: 'TIMES', target: 1, onlyIn: v }, D('08')); p.at = T('09');
    await p.send('POST', `/routine/items/${t}/archive`, { from: D('09') }); await p.send('POST', `/routine/items/${t}/unarchive`, { from: D('09') });
    expect(await sizes(p, t, '08', '14')).toBe('1 1 1 1 1 out out');
  });
  it('E2 once it has joined the usual routine, it comes back to that', async () => {
    const p = await Person.make(T('08')); const v = await p.version(); await p.turnOn(v, D('08'), D('09'));
    const t = await p.habit({ name: 'Tarawih', unit: 'TIMES', target: 1, onlyIn: v }, D('08'));
    await p.send('POST', `/routine/items/${t}/resume`, { from: D('10') }); p.at = T('11');
    await p.send('POST', `/routine/items/${t}/archive`, { from: D('11') }); await p.send('POST', `/routine/items/${t}/unarchive`, { from: D('12') });
    expect(await sizes(p, t, '08', '14')).toBe('1 1 1 out 1 1 1');
  });
  it('E3 Undo of removed excused days, twice, and removing the same twice', async () => {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('08')); const x = (await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('08') })).excused[0]!; p.at = T('10');
    const put = (b: object) => p.send('PUT', `/routine/excused/${x.id}`, b);
    await put({ endDate: D('07') }); await put({ endDate: D('07') }); expect(await sizes(p, read, '08', '10')).toBe('5 5 5');
    await put({ endDate: null }); await put({ endDate: null }); expect(await sizes(p, read, '08', '10')).toBe('ex ex ex');
  });
  it('E4 "still wanted" said to days already removed does not bring them back', async () => {
    const p = await Person.make(T('08')); const read = await p.habit({}, D('08')); const x = (await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: D('08') })).excused[0]!;
    await p.send('PUT', `/routine/excused/${x.id}`, { endDate: D('07') }); await p.send('PUT', `/routine/excused/${x.id}`, { wanted: true });
    expect(await sizes(p, read, '08', '10')).toBe('5 5 5');
  });
});
