import type { OwnEntry, OwnItem, OwnList } from '@/api/own';
import type { RangeInsights } from '@/api/rhythm';
<<<<<<< HEAD
import type { RoutineItem } from '@/api/routine';
=======
import type { RoutineCalendar, RoutineItem } from '@/api/routine';
>>>>>>> feat/own-lists
import { daySummary, ownList, rangeInsights, routineItem } from '@/api/schemas';
import type { DaySummary } from '@/api/tracking-summary';
import { eachDay } from '@/features/rhythm/dates';
import { spanOn } from '@/features/routine/credit';
import type { Day } from '@/features/shared/dates';
import { Ledger, MemoryShelf } from '../ledger';
import { merged } from '../merge';
import { localServer, type Asked } from '../server';
import { settle } from '../settle';
import { WORLD } from '../world';

/** Lists of the person's own, and habits every few days or on dates of a month: through the app's own server, as the screens ask. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
/** A Wednesday, 26 Sha'ban 1448. */
const START = '2027-02-03';
const ALL = [0, 1, 2, 3, 4, 5, 6];

class Person {
  today = START;
  hour = 9;
  private asked = 0;
  private constructor(readonly ledger: Ledger, readonly name: string) {}
  static make = async (name = 'a') => new Person(await Ledger.open(new MemoryShelf()), name);
  ask = async (method: Asked['method'], path: string, body?: unknown, query?: Record<string, unknown>) => {
    const now = Date.parse(`${this.today}T00:00:00Z`) + this.hour * 3_600_000 + (this.asked += 1);
    jest.setSystemTime(now);
    return await localServer({ ledger: this.ledger, userId: 'u', account: () => ({}), world: WORLD, now: () => now })({ method, path, body, query, key: method === 'POST' ? `${this.name}-${this.asked}` : undefined });
  };
  async send<T>(method: Asked['method'], path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
    const { status, body: answer } = await this.ask(method, path, body, query);
    if (status >= 400) throw new Error(`${method} ${path}: ${JSON.stringify(answer)}`);
    return (answer as { data: T } | null)?.data as T;
  }
  refusal = async (method: Asked['method'], path: string, body?: unknown) => {
    const { status, body: answer } = await this.ask(method, path, body);
    return status < 400 ? 'taken' : (answer as { error: { code: string } }).error.code;
  };
  lists = async () => (await this.send<OwnList[]>('GET', '/own/lists')).map((l) => ownList.parse(l));
  list = async (name = 'Medicines', more: object = {}) => (await this.send<OwnList>('POST', '/own/lists', { name, icon: 'health', ...more })).id;
  thing = async (list: string, name: string, more: object = {}) => (await this.send<OwnItem>('POST', `/own/lists/${list}/items`, { name, kind: 'DONE', ...more })).id;
  log = (itemId: string, date: Day, more: object = {}) => this.send<OwnEntry>('POST', '/own/entries', { itemId, date, ...more });
  day = async (date: Day) => daySummary.parse(await this.send<DaySummary>('GET', '/tracking/summary', undefined, { date }));
  report = async (startDate: Day, endDate: Day) => rangeInsights.parse(await this.send<RangeInsights>('GET', '/tracking/summary/insights', undefined, { startDate, endDate, today: this.today }));
}

/** Two devices of one person exchange everything, as the lockbox does. */
function meet(a: Person, b: Person) {
  const [ofA, ofB] = [all(a.ledger), all(b.ledger)];
  for (const [to, from] of [[b.ledger, ofA], [a.ledger, ofB]] as const) {
    for (const [name, record] of from) to.receive(name, to.record(name) ? merged(to.record(name)!, record) : record);
    settle(to, []);
  }
}
const all = (l: Ledger) => l.names().map((n) => [n, l.record(n)!] as const);

describe('a list of one’s own', () => {
  it('keeps each kind of thing as it was said, and refuses half of one', async () => {
    const p = await Person.make();
    const l = await p.list('Mine');
    const kinds = {
      done: await p.thing(l, 'Tablet'),
      count: await p.thing(l, 'Water', { kind: 'COUNT', word: 'glasses' }),
      weight: await p.thing(l, 'Weight', { kind: 'AMOUNT', word: 'kg' }),
      pressure: await p.thing(l, 'Blood pressure', { kind: 'AMOUNT', word: 'mmHg', pair: true }),
      time: await p.thing(l, 'Woke up', { kind: 'TIME' }),
      note: await p.thing(l, 'A line', { kind: 'NOTE' }),
    };
    await p.log(kinds.done, START, { t: '08:10' });
    await p.log(kinds.count, START, { n: 3 });
    await p.log(kinds.weight, START, { n: 72.4 });
    await p.log(kinds.pressure, START, { n: 120, m: 80 });
    await p.log(kinds.time, START, { t: '05:10' });
    await p.log(kinds.note, START, { notes: 'A good day' });
    expect((await p.day(START)).own!.map((e) => [e.n, e.m, e.t, e.notes])).toEqual([[null, null, '08:10', null], [3, null, null, null], [72.4, null, null, null], [120, 80, null, null], [null, null, '05:10', null], [null, null, null, 'A good day']]);
    for (const [id, body, code] of [[kinds.count, {}, 'OWN_COUNT_REQUIRED'], [kinds.count, { n: 0 }, 'OWN_COUNT_REQUIRED'], [kinds.weight, {}, 'OWN_NUMBER_REQUIRED'], [kinds.pressure, { n: 120 }, 'OWN_NUMBER_REQUIRED'], [kinds.time, {}, 'OWN_TIME_REQUIRED'], [kinds.note, { notes: '  ' }, 'OWN_WORDS_REQUIRED']] as const) {
      expect(await p.refusal('POST', '/own/entries', { itemId: id, date: START, ...body })).toBe(code);
    }
    expect(await p.refusal('POST', '/own/entries', { itemId: l, date: START })).not.toBe('taken');
  });

  it('takes a new name and a new word on old days too, and keeps what is kept once something is logged', async () => {
    const p = await Person.make();
    const l = await p.list();
    const id = await p.thing(l, 'Water', { kind: 'COUNT', word: 'glasses' });
    // Nothing is logged yet, so it may still be another kind
    await p.send('PUT', `/own/lists/${l}/items/${id}`, { kind: 'AMOUNT', word: 'ml' });
    await p.send('PUT', `/own/lists/${l}/items/${id}`, { kind: 'COUNT', word: 'glasses' });
    await p.log(id, START, { n: 2 });
    p.today = '2027-02-20';
    await p.send('PUT', `/own/lists/${l}/items/${id}`, { name: 'Water, plain', word: 'cups' });
    expect((await p.report(START, '2027-02-20')).own).toMatchObject([{ name: 'Medicines', items: [{ name: 'Water, plain', word: 'cups', times: 1, total: 2 }] }]);
    expect(await p.refusal('PUT', `/own/lists/${l}/items/${id}`, { kind: 'NOTE' })).toBe('OWN_KIND_SETTLED');
    expect(await p.refusal('PUT', `/own/lists/${l}/items/${id}`, { word: null })).toBe('taken');
  });

  it('put away keeps its days and frees its name; back again it is whole', async () => {
    const p = await Person.make();
    const l = await p.list();
    const id = await p.thing(l, 'Tablet', { when: { days: ALL } });
    await p.log(id, START);
    await p.send('PUT', `/own/lists/${l}`, { archived: true });
    expect((await p.lists())[0]).toMatchObject({ archivedAt: expect.any(String), items: [{ uses: 1 }] });
    expect((await p.report(START, START)).own).toMatchObject([{ archived: true, items: [{ times: 1 }] }]);
    const other = await p.list('medicines');
    expect(await p.refusal('PUT', `/own/lists/${l}`, { archived: false })).toBe('OWN_LIST_EXISTS');
    await p.send('DELETE', `/own/lists/${other}`);
    await p.send('PUT', `/own/lists/${l}`, { archived: false });
    expect(await p.lists()).toMatchObject([{ name: 'Medicines', archivedAt: null, items: [{ name: 'Tablet', uses: 1, when: { days: ALL } }] }]);
  });

  it('is only deleted with its days when that is asked, and then leaves nothing', async () => {
    const p = await Person.make();
    const l = await p.list();
    const [gone, stays] = [await p.thing(l, 'Old tablet'), await p.thing(l, 'Tablet')];
    for (const d of eachDay('2027-01-20', START)) for (const id of [gone, stays]) await p.log(id, d);
    expect(await p.refusal('DELETE', `/own/lists/${l}/items/${gone}`)).toBe('ITEM_IN_USE');
    expect(await p.refusal('DELETE', `/own/lists/${l}`)).toBe('ITEM_IN_USE');
    await p.send('DELETE', `/own/lists/${l}/items/${gone}`, { entries: true });
    expect((await p.report('2027-01-20', START)).own).toMatchObject([{ items: [{ name: 'Tablet', times: 15 }] }]);
    expect((await p.day(START)).own).toHaveLength(1);
    await p.send('DELETE', `/own/lists/${l}`, { entries: true });
    expect(await p.lists()).toEqual([]);
    expect((await p.report('2027-01-20', START)).own).toBeUndefined();
    expect((await p.day(START)).own ?? []).toEqual([]);
  });

  it('an entry can be changed, moved to another day, and taken back', async () => {
    const p = await Person.make();
    const l = await p.list();
    const id = await p.thing(l, 'Weight', { kind: 'AMOUNT', word: 'kg' });
    const e = await p.log(id, START, { n: 72.4, notes: 'Before breakfast' });
    await p.send('PUT', `/own/entries/${e.id}`, { date: '2027-02-01', n: 71.9, notes: null });
    expect((await p.day(START)).own ?? []).toEqual([]);
    expect((await p.day('2027-02-01')).own).toMatchObject([{ id: e.id, n: 71.9, notes: null }]);
    expect(await p.refusal('PUT', `/own/entries/${e.id}`, { n: null })).toBe('OWN_NUMBER_REQUIRED');
    await p.send('DELETE', `/own/entries/${e.id}`);
    expect((await p.lists())[0]!.items[0]).toMatchObject({ uses: 0, last: null });
  });

  it('things keep the order they are put in, and a list has room for so many', async () => {
    const p = await Person.make();
    const l = await p.list();
    const ids = [await p.thing(l, 'A'), await p.thing(l, 'B'), await p.thing(l, 'C')];
    await p.send('PUT', `/own/lists/${l}/order`, { ids: [ids[2], ids[0], ids[1]] });
    expect((await p.lists())[0]!.items.map((i) => i.name).join('')).toBe('CAB');
    for (let i = 3; i < 40; i += 1) await p.thing(l, `More ${i}`);
    expect(await p.refusal('POST', `/own/lists/${l}/items`, { name: 'One too many', kind: 'DONE' })).toBe('OWN_LIST_FULL');
  });
});

describe('beside every other number', () => {
  it('changes none of them, whatever is made, logged, renamed or deleted', async () => {
    const p = await Person.make();
    const gym = (await p.send<RoutineItem>('POST', '/routine/items', { kind: 'CUSTOM', name: 'Gym', unit: 'TIMES', target: 1, days: ALL, startDate: '2027-01-20' })).id;
    await p.send('POST', '/routine/goals', { kind: 'KEEP', title: 'Gym', itemIds: [gym], target: 5, startDate: '2027-01-20' });
    for (const d of eachDay('2027-01-20', '2027-01-28')) await p.send('PUT', `/routine/items/${gym}/days/${d}`, { amount: 1 });
    await p.send('POST', '/tracking/quran', { date: START, surahNumber: 18, quranActivityTypeId: 'RECITATION', versesCount: 10 });
    const others = async () => {
      const { own: _own, ...report } = await p.report('2027-01-20', START);
      const { own: _mine, ...day } = await p.day(START);
      const { days } = await p.send<{ days: { counts: Record<string, number> }[] }>('GET', '/tracking/summary/days', undefined, { startDate: START, endDate: START });
      const { own: _n, ...rest } = days[0]!.counts;
      return JSON.stringify([report, day, rest, await p.send('GET', '/routine/goals')]);
    };
    const before = await others();
    const l = await p.list('Medicines', { place: 'health' });
    const id = await p.thing(l, 'Tablet', { when: { days: ALL }, perDay: 2 });
    expect(await others()).toBe(before);
    for (const d of eachDay('2027-01-20', START)) await p.log(id, d);
    expect(await others()).toBe(before);
    await p.send('PUT', `/own/lists/${l}`, { name: 'Tablets', archived: true });
    expect(await others()).toBe(before);
    await p.send('DELETE', `/own/lists/${l}`, { entries: true });
    expect(await others()).toBe(before);
  });

  it('grows by itself: days, how often, totals, and the last number of each day', async () => {
    const p = await Person.make();
    const l = await p.list('Mine', { place: 'health' });
    const [water, weight, woke] = [await p.thing(l, 'Water', { kind: 'COUNT', word: 'glasses' }), await p.thing(l, 'Weight', { kind: 'AMOUNT', word: 'kg' }), await p.thing(l, 'Woke', { kind: 'TIME' })];
    await p.thing(l, 'Never logged');
    await p.log(water, '2027-02-01', { n: 2 });
    await p.log(water, '2027-02-01', { n: 3 });
    await p.log(water, START, { n: 1 });
    await p.log(weight, '2027-02-01', { n: 73 });
    await p.log(weight, '2027-02-01', { n: 72.5 });
    await p.log(woke, START, { t: '05:10' });
    expect((await p.report('2027-02-01', START)).own).toMatchObject([
      {
        place: 'health',
        items: [
          { name: 'Water', times: 3, total: 6, days: ['2027-02-01', START] },
          { name: 'Weight', times: 2, total: null, values: [{ date: '2027-02-01', n: 72.5 }] },
          { name: 'Woke', values: [{ date: START, n: 310 }] },
        ],
      },
    ]);
    expect((await p.report('2027-01-01', '2027-01-31')).own).toBeUndefined();
  });
});

describe('on two devices', () => {
  it('both keep what each did, whichever way they meet', async () => {
    const [a, b] = [await Person.make('a'), await Person.make('b')];
    const l = await a.list();
    const id = await a.thing(l, 'Tablet');
    meet(a, b);
    b.hour = 11;
    await a.send('PUT', `/own/lists/${l}`, { name: 'My tablets' });
    await a.log(id, START, { t: '08:00' });
    await b.thing(l, 'Drops');
    await b.log(id, START, { t: '20:00' });
    meet(a, b);
    meet(a, b);
    for (const p of [a, b]) {
      expect(await p.lists()).toMatchObject([{ name: 'My tablets', items: [{ name: 'Tablet', uses: 2 }, { name: 'Drops' }] }]);
      expect((await p.day(START)).own!.map((e) => e.t)).toEqual(['08:00', '20:00']);
    }
    expect(await a.lists()).toEqual(await b.lists());
  });

  it('one deleted here and logged there comes back put away, with its day', async () => {
    const [a, b] = [await Person.make('a'), await Person.make('b')];
    const l = await a.list();
    const id = await a.thing(l, 'Tablet');
    await a.thing(l, 'Drops');
    meet(a, b);
    b.hour = 11;
    await a.send('DELETE', `/own/lists/${l}`);
    await b.log(id, START);
    meet(a, b);
    meet(a, b);
    for (const p of [a, b]) {
      const [list] = await p.lists();
      expect(list).toMatchObject({ archivedAt: expect.any(String) });
      expect(list!.items.find((i) => i.id === id)).toMatchObject({ uses: 1 });
      expect((await p.report(START, START)).own).toMatchObject([{ items: [{ name: 'Tablet', times: 1 }] }]);
    }
    expect(await a.lists()).toEqual(await b.lists());
  });

  it('is the same after the app is closed and opened', async () => {
    const shelf = new MemoryShelf();
    const ledger = await Ledger.open(shelf);
    const p = Object.assign(await Person.make(), { ledger });
    const id = await p.thing(await p.list(), 'Tablet', { when: { days: ALL, month: { of: 'ISLAMIC', on: [13] } } });
    await p.log(id, START);
    const before = await p.lists();
    await ledger.save();
    expect(await Object.assign(await Person.make('c'), { ledger: await Ledger.open(shelf) }).lists()).toEqual(before);
  });
});

describe('a habit every few days, or on dates of a month', () => {
  const habit = (p: Person, more: object, startDate = START) => p.send<RoutineItem>('POST', '/routine/items', { kind: 'CUSTOM', name: 'Plants', unit: 'TIMES', target: 1, days: ALL, startDate, ...more });
  const item = async (p: Person, id: string) => routineItem.parse((await p.send<RoutineItem[]>('GET', '/routine/items')).find((i) => i.id === id));
  const askedOn = async (p: Person, id: string, from: Day, to: Day) => (await item(p, id)).spans.length && (await Promise.all(eachDay(from, to).map(async (d) => ((await p.report(d, d)).routine?.items.find((i) => i.id === id)?.planned ? d : null)))).filter(Boolean);

  it('is asked on its days only, and nothing else is missed', async () => {
    const p = await Person.make();
    const { id } = await habit(p, { every: { days: 3, from: START } });
    p.today = '2027-02-20';
    expect(await askedOn(p, id, START, '2027-02-13')).toEqual([START, '2027-02-06', '2027-02-09', '2027-02-12']);
    for (const d of [START, '2027-02-06', '2027-02-08']) await p.send('PUT', `/routine/items/${id}/days/${d}`, { amount: 1 });
    expect((await p.report(START, '2027-02-13')).routine!.items[0]).toMatchObject({ kept: 2, planned: 4, amount: 3 });
  });

  it('is asked on the white days, and a new plan leaves the days before it alone', async () => {
    const p = await Person.make();
    const { id } = await habit(p, { month: { of: 'ISLAMIC', on: [13, 14, 15] } });
    p.today = '2027-02-25';
    // Ramadan began on 8 February
    expect(await askedOn(p, id, START, '2027-02-24')).toEqual(['2027-02-20', '2027-02-21', '2027-02-22']);
    await p.send('PUT', `/routine/items/${id}/plan`, { from: '2027-02-25', unit: 'TIMES', target: 1, days: [1] });
    p.today = '2027-03-10';
    expect(await askedOn(p, id, START, '2027-03-09')).toEqual(['2027-02-20', '2027-02-21', '2027-02-22', '2027-03-01', '2027-03-08']);
    expect(spanOn(await item(p, id), '2027-02-21')?.month).toMatchObject({ on: [13, 14, 15] });
    expect(spanOn(await item(p, id), '2027-03-01')?.month).toBeUndefined();
  });

  it('refuses a plan that never falls on a day', async () => {
    const p = await Person.make();
    const body = { kind: 'CUSTOM', name: 'Plants', unit: 'TIMES', target: 1, days: ALL, startDate: START };
    for (const more of [{ every: { days: 1, from: START } }, { every: { days: 400, from: START } }, { month: { of: 'ISLAMIC', on: [] } }, { month: { of: 'CALENDAR', on: [32] } }, { month: { of: 'MOON', on: [1] } }]) expect(await p.refusal('POST', '/routine/items', { ...body, ...more })).not.toBe('taken');
  });
});
<<<<<<< HEAD
=======

describe('a fast is never asked for on Eid', () => {
  const fast = async (p: Person, more: object, startDate = START) => ((p.today = startDate), await p.send<RoutineItem>('POST', '/routine/items', { kind: 'FASTING', name: 'Fast', unit: 'TIMES', target: 1, days: ALL, startDate, ...more })).id;
  const row = async (p: Person, id: string, from: Day, to: Day) => (await p.report(from, to)).routine?.items.find((i) => i.id === id);
  const askedOn = async (p: Person, id: string, from: Day, to: Day) => {
    const found: Day[] = [];
    for (const d of eachDay(from, to)) if ((await row(p, id, d, d))?.planned) found.push(d);
    return found;
  };
  /** Eid al-Fitr is 9 March 2027 in the calendar, Eid al-Adha 16 May. */
  it.each([
    ['every other day: the count goes on underneath', { every: { days: 2, from: '2027-03-05' } }, '2027-03-05', '2027-03-15', ['2027-03-05', '2027-03-07', '2027-03-11', '2027-03-13', '2027-03-15']],
    ['Mondays and Thursdays, as it was before', { days: [1, 4] }, '2027-05-10', '2027-05-27', ['2027-05-10', '2027-05-13', '2027-05-24', '2027-05-27']],
    ['every day', {}, '2027-05-14', '2027-05-22', ['2027-05-14', '2027-05-15', '2027-05-21', '2027-05-22']],
    ['the white days', { month: { of: 'ISLAMIC', on: [13, 14, 15] } }, '2027-05-01', '2027-05-31', ['2027-05-21']],
    ['a date of the calendar month', { month: { of: 'CALENDAR', on: [9, 11] } }, '2027-03-01', '2027-03-31', ['2027-03-11']],
  ])('%s', async (_name, more, from, to, asked) => {
    const p = await Person.make();
    const id = await fast(p, more, from);
    p.today = '2027-06-10';
    expect(await askedOn(p, id, from, to)).toEqual(asked);
    expect(await row(p, id, from, to)).toMatchObject({ planned: asked.length, kept: 0 });
  });

  it('so many times a week: a week with Eid in it asks for fewer, and never on the day', async () => {
    const p = await Person.make();
    const id = await fast(p, { perWeek: 5 }, '2027-05-03');
    p.today = '2027-06-10';
    // Monday 17 to Sunday 23 May has three days left for it
    expect((await askedOn(p, id, '2027-05-17', '2027-05-23')).every((d) => d > '2027-05-20')).toBe(true);
    expect((await row(p, id, '2027-05-17', '2027-05-23'))!.planned).toBe(2);
    expect((await row(p, id, '2027-05-24', '2027-05-30'))!.planned).toBe(5);
    expect((await p.day('2027-05-18')).weeks).toMatchObject([{ of: 2, before: 0 }]);
  });

  it('a routine for a while: not in the ten days of Dhul Hijjah, and in Ramadan as long as theirs lasts', async () => {
    const p = await Person.make();
    const id = await fast(p, { days: [1] });
    const plan = { as: 'OWN', unit: 'TIMES', target: 1, days: ALL, from: START };
    for (const [kind, name, startDate, endDate] of [['OWN', 'Ten days', '2027-05-07', '2027-05-16'], ['RAMADAN', 'Ramadan', '2027-02-09', '2027-03-09']]) {
      const { versions } = await p.send<RoutineCalendar>('POST', '/routine/versions', { kind, name });
      const versionId = versions.find((v) => v.name === name)!.id;
      await p.send('PUT', `/routine/versions/${versionId}/items/${id}`, plan);
      await p.send('POST', '/routine/switches', { versionId, startDate, endDate });
    }
    p.today = '2027-06-10';
    expect(await askedOn(p, id, '2027-05-13', '2027-05-24')).toEqual(['2027-05-13', '2027-05-14', '2027-05-15', '2027-05-24']);
    // The moon came a day later where they are, and they said so: the 30th fast is asked for, and Eid the day after isn't
    expect(await askedOn(p, id, '2027-03-06', '2027-03-16')).toEqual(['2027-03-06', '2027-03-07', '2027-03-08', '2027-03-09', '2027-03-15']);
  });

  it('what is fasted on a day left out is kept as done, and nothing else is moved', async () => {
    const p = await Person.make();
    const id = await fast(p, {}, '2027-05-14');
    const walk = (await p.send<RoutineItem>('POST', '/routine/items', { kind: 'CUSTOM', name: 'Walk', unit: 'TIMES', target: 1, days: ALL, startDate: '2027-05-14' })).id;
    p.today = '2027-05-25';
    for (const d of ['2027-05-15', '2027-05-20', '2027-05-21']) await p.send('PUT', `/routine/items/${id}/days/${d}`, { amount: 1 });
    expect(await row(p, id, '2027-05-14', '2027-05-22')).toMatchObject({ planned: 4, kept: 2, amount: 3, keptDays: ['2027-05-15', '2027-05-20', '2027-05-21'] });
    expect(await row(p, walk, '2027-05-14', '2027-05-22')).toMatchObject({ planned: 9 });
  });
});
>>>>>>> feat/own-lists
