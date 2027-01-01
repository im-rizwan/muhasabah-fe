import type { Goal, RoutineCalendar, RoutineItem } from '@/api/routine';
import type { RangeInsights } from '@/api/rhythm';
import type { DaySummary } from '@/api/tracking-summary';
import { goal as goalShape, routineCalendar, routineItem, daySummary, rangeInsights as insightShape } from '@/api/schemas';
import { creditDay, spanOn } from '@/features/routine/credit';
import { addDays, eachDay, weekday } from '@/features/rhythm/dates';
import type { Day } from '@/features/shared/dates';
import { shareOf } from '../calendar';
import { Ledger, MemoryShelf } from '../ledger';
import { merged } from '../merge';
import { localServer, type Asked } from '../server';
import { settle } from '../settle';
import { WORLD } from '../world';
import { BEFORE } from '../__testutils__/person';

/** Versions of the routine, excused days, so many times a week, and goals over several habits: through the app's own server, as the screens ask. */

jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
/** A Wednesday. */
const START = '2027-02-03';

class Person {
  today = START;
  hour = 9;
  private asked = 0;
  private constructor(readonly ledger: Ledger, readonly name: string) {}
  static async make(name = 'a') {
    const ledger = await Ledger.open(new MemoryShelf());
    // The days from before they were on side by side: kept, and counted as they were (beside.test.ts has the new ones)
    ledger.calendar.set('me', BEFORE);
    return new Person(ledger, name);
  }
  private readonly ask = (asked: Asked) => {
    const now = Date.parse(`${this.today}T00:00:00Z`) + this.hour * 3_600_000 + (this.asked += 1);
    jest.setSystemTime(now);
    return localServer({ ledger: this.ledger, userId: 'u', account: () => ({}), world: WORLD, now: () => now })(asked);
  };
  async send<T>(method: Asked['method'], path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
    const { status, body: answer } = await this.ask({ method, path, body, query, key: method === 'POST' ? `${this.name}-${this.asked}` : undefined });
    if (status >= 400) throw new Error(`${method} ${path}: ${JSON.stringify(answer)}`);
    return (answer as { data: T } | null)?.data as T;
  }
  habit = async (body: object, startDate = START) => (await this.send<RoutineItem>('POST', '/routine/items', { kind: 'CUSTOM', name: 'Read', unit: 'PAGES', target: 5, startDate, ...body })).id;
  tick = (id: string, date: Day, amount = 1) => this.send('PUT', `/routine/items/${id}/days/${date}`, { amount });
  item = async (id: string) => routineItem.parse((await this.send<RoutineItem[]>('GET', '/routine/items')).find((i) => i.id === id));
  calendar = async () => routineCalendar.parse(await this.send<RoutineCalendar>('GET', '/routine/calendar'));
  version = async (kind = 'RAMADAN', name = 'Ramadan') => (await this.send<RoutineCalendar>('POST', '/routine/versions', { kind, name })).versions.find((v) => v.name === name)!.id;
  say = (version: string, habit: string, body: object, from = this.today) => this.send('PUT', `/routine/versions/${version}/items/${habit}`, { from, ...body });
  turnOn = (versionId: string, startDate: Day, endDate: Day) => this.send<RoutineCalendar>('POST', '/routine/switches', { versionId, startDate, endDate });
  numbers = async (id: string, startDate: Day, endDate: Day, today = addDays(endDate, 1)) => insightShape.parse(await this.send<RangeInsights>('GET', '/tracking/summary/insights', undefined, { startDate, endDate, today })).routine!.items.find((i) => i.id === id);
  goal = async (id: string) => goalShape.parse((await this.send<Goal[]>('GET', '/routine/goals')).find((g) => g.id === id));
  day = async (date: Day) => daySummary.parse(await this.send<DaySummary>('GET', '/tracking/summary', undefined, { date }));
}
const sizes = (item: RoutineItem, from: Day, to: Day) => eachDay(from, to).map((d) => { const s = spanOn(item, d); return s ? (s.excused ? 'excused' : s.target) : 'out'; }).join(' ');
const OWN = { as: 'OWN', unit: 'PAGES', target: 20 };

describe('a version of the routine', () => {
  it('says only what is different, for its days, and gives the usual size back by itself', async () => {
    const p = await Person.make();
    const [read, walk, call] = [await p.habit({}), await p.habit({ name: 'Walk', target: 3 }), await p.habit({ name: 'Call', target: 1 })];
    const v = await p.version();
    await p.say(v, read, OWN);
    await p.say(v, walk, { as: 'OUT' });
    await p.turnOn(v, '2027-02-08', '2027-02-10');
    const at = async (id: string) => sizes(await p.item(id), '2027-02-06', '2027-02-12');
    expect(await at(read)).toBe('5 5 20 20 20 5 5');
    expect(await at(walk)).toBe('3 3 out out out 3 3');
    expect(await at(call)).toBe('1 1 1 1 1 1 1');
    // The size it has when no version is on is still told apart
    expect((await p.item(read)).usual).toMatchObject({ target: 5, endDate: null });
  });

  it('never asks a day of the past for something else, whatever is changed later', async () => {
    const p = await Person.make();
    const read = await p.habit({});
    const v = await p.version();
    await p.say(v, read, OWN);
    await p.turnOn(v, '2027-02-04', '2027-02-20');
    p.today = '2027-02-10';
    const before = sizes(await p.item(read), '2027-02-03', '2027-02-09');
    await p.say(v, read, { ...OWN, target: 10 });
    expect(sizes(await p.item(read), '2027-02-03', '2027-02-21')).toBe('5 20 20 20 20 20 20 10 10 10 10 10 10 10 10 10 10 10 5');
    p.today = '2027-02-12';
    await p.say(v, read, { as: 'OUT' });
    await p.send('PUT', `/routine/items/${read}/plan`, { from: p.today, unit: 'PAGES', target: 7 });
    expect(sizes(await p.item(read), '2027-02-03', '2027-02-21')).toBe('5 20 20 20 20 20 20 10 10 out out out out out out out out out 7');
    await p.send('DELETE', `/routine/versions/${v}`, { from: p.today });
    expect(sizes(await p.item(read), '2027-02-03', '2027-02-14')).toBe('5 20 20 20 20 20 20 10 10 7 7 7');
    expect(sizes(await p.item(read), '2027-02-03', '2027-02-09')).toBe(before);
    expect((await p.calendar()).versions).toEqual([]);
  });

  it('makes room for another in the middle, and takes up the first again', async () => {
    const p = await Person.make();
    const read = await p.habit({});
    const [ramadan, travel] = [await p.version(), await p.version('TRAVEL', 'Travel')];
    await p.say(ramadan, read, OWN);
    await p.say(travel, read, { ...OWN, target: 2 });
    await p.turnOn(ramadan, '2027-02-08', '2027-02-14');
    const { switches } = await p.turnOn(travel, '2027-02-10', '2027-02-11');
    // The one turned on last comes first, and is the one that is on
    expect(switches.map((s) => [s.startDate, s.endDate])).toEqual([['2027-02-10', '2027-02-11'], ['2027-02-08', '2027-02-14']]);
    expect(sizes(await p.item(read), '2027-02-07', '2027-02-15')).toBe('5 20 20 2 2 20 20 20 5');
    // Home early: Ramadan is there again at once
    await p.send('PUT', `/routine/switches/${switches[0]!.id}`, { endDate: '2027-02-10' });
    expect(sizes(await p.item(read), '2027-02-07', '2027-02-15')).toBe('5 20 20 2 20 20 20 20 5');
  });

  it('keeps the five prayers in every version, whole', async () => {
    const p = await Person.make();
    const five = await p.habit({ kind: 'PRAYERS', unit: 'PRAYERS', prayers: ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'] });
    const v = await p.version();
    await expect(p.say(v, five, { as: 'OUT' })).rejects.toThrow('main routine');
    await p.turnOn(v, START, '2027-02-08');
    expect(sizes(await p.item(five), START, '2027-02-09')).toBe('5 5 5 5 5 5 5');
  });

  it('can hold a habit of its own, which is nowhere else', async () => {
    const p = await Person.make();
    const v = await p.version();
    await p.turnOn(v, '2027-02-08', '2027-02-10');
    const tarawih = await p.habit({ name: 'Tarawih', target: 1, onlyIn: v });
    expect(sizes(await p.item(tarawih), '2027-02-07', '2027-02-11')).toBe('out 1 1 1 out');
    expect(await p.item(tarawih)).toMatchObject({ onlyIn: v });
    p.today = '2027-02-09';
    await p.tick(tarawih, '2027-02-08');
    await p.send('POST', `/routine/items/${tarawih}/archive`, { from: '2027-02-09' });
    expect(sizes(await p.item(tarawih), '2027-02-07', '2027-02-11')).toBe('out 1 out out out');
    expect(await p.numbers(tarawih, '2027-02-07', '2027-02-11')).toMatchObject({ planned: 1, kept: 1 });
  });
});

describe('excused days', () => {
  it('ask for nothing and count what is done', async () => {
    const p = await Person.make();
    const read = await p.habit({});
    const { excused } = await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: '2027-02-04' });
    p.today = '2027-02-08';
    await p.tick(read, '2027-02-05', 5);
    await p.tick(read, '2027-02-08', 5);
    await p.send('PUT', `/routine/excused/${excused[0]!.id}`, { endDate: '2027-02-06' });
    expect(sizes(await p.item(read), START, '2027-02-08')).toBe('5 excused excused excused 5 5');
    // The 3rd and the 7th were asked and not done, the 8th was done; the days between are no gap
    expect(await p.numbers(read, START, '2027-02-08')).toMatchObject({ planned: 3, kept: 1, amount: 10, keptDays: ['2027-02-05', '2027-02-08'] });
    const credit = creditDay(await p.item(read), '2027-02-05', await p.day('2027-02-05'));
    expect(credit).toMatchObject({ planned: false, kept: true });
  });

  it('go on until they are switched off, once however often they are switched on', async () => {
    const p = await Person.make();
    await p.habit({});
    await p.send('POST', '/routine/excused', { startDate: START });
    const { excused } = await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: START });
    expect(excused).toEqual([{ id: expect.any(String), startDate: START, endDate: null, wanted: false }]);
    // Switched off the same day: there were none
    expect((await p.send<RoutineCalendar>('PUT', `/routine/excused/${excused[0]!.id}`, { endDate: '2027-02-02' })).excused).toEqual([]);
  });
});

describe('so many times a week', () => {
  // Monday 8 February on
  const week = eachDay('2027-02-08', '2027-02-14');
  const gym = { name: 'Gym', unit: 'TIMES', target: 1, perWeek: 3 };

  it('counts a day as missed only once the week can’t reach it any more', async () => {
    const p = await Person.make();
    p.today = '2027-02-08';
    const id = await p.habit(gym, '2027-02-08');
    p.today = '2027-02-14';
    await p.tick(id, '2027-02-09');
    const asked = async (today: Day) => (await p.numbers(id, week[0]!, week[6]!, today))!;
    // Six days gone and one done: two were still possible until Friday had passed
    expect((await asked('2027-02-12')).askedDays).toEqual(['2027-02-09']);
    expect((await asked('2027-02-14')).askedDays).toEqual(['2027-02-09', '2027-02-13']);
    expect(await asked('2027-02-15')).toMatchObject({ planned: 3, kept: 1 });
  });

  it('never asks for more than its number, and says how the week stands', async () => {
    const p = await Person.make();
    p.today = '2027-02-08';
    const id = await p.habit(gym, '2027-02-08');
    p.today = '2027-02-12';
    for (const d of week.slice(0, 4)) await p.tick(id, d);
    expect(await p.numbers(id, week[0]!, week[6]!)).toMatchObject({ planned: 3, kept: 3, keptDays: week.slice(0, 4) });
    const [third, fifth] = [creditDay(await p.item(id), week[2]!, await p.day(week[2]!))!, creditDay(await p.item(id), week[4]!, await p.day(week[4]!))!];
    expect(third).toMatchObject({ planned: true, kept: true, week: { done: 3, of: 3 } });
    expect(fifth).toMatchObject({ planned: false, kept: false, week: { done: 4, of: 3 } });
  });

  it('asks less of a week that is shorter, never as much in fewer days', async () => {
    expect([7, 6, 5, 4, 3, 2, 1, 0].map((n) => shareOf(3, n))).toEqual([3, 3, 2, 2, 1, 1, 0, 0]);
    expect([7, 6, 5, 4, 3, 2, 1, 0].map((n) => shareOf(6, n))).toEqual([6, 5, 4, 3, 3, 2, 1, 0]);
    const p = await Person.make();
    p.today = '2027-02-08';
    const id = await p.habit(gym, '2027-02-08');
    p.today = '2027-02-10';
    const { excused } = await p.send<RoutineCalendar>('POST', '/routine/excused', { startDate: '2027-02-10' });
    p.today = '2027-02-14';
    await p.send('PUT', `/routine/excused/${excused[0]!.id}`, { endDate: '2027-02-13' });
    // Three days were left of the week: once
    expect(await p.numbers(id, week[0]!, week[6]!)).toMatchObject({ planned: 1, kept: 0 });
  });
});

describe('a goal over several habits', () => {
  it('counts a day once everything asked of it was done', async () => {
    const p = await Person.make();
    const [read, fast] = [await p.habit({}), await p.habit({ name: 'Fast', kind: 'FASTING', unit: 'TIMES', target: 1, days: [1, 4] })];
    p.today = '2027-02-08';
    const { id } = await p.send<Goal>('POST', '/routine/goals', { kind: 'KEEP', title: 'Both', itemIds: [read, fast], target: 4, startDate: START });
    for (const d of ['2027-02-03', '2027-02-04', '2027-02-05', '2027-02-08']) await p.tick(read, d, 5);
    // Thursday the 4th asked for both, and only one was done
    expect(await p.goal(id)).toMatchObject({ value: 2, itemId: read, itemIds: [read, fast] });
    await p.tick(fast, '2027-02-04');
    await p.tick(fast, '2027-02-08');
    expect(await p.goal(id)).toMatchObject({ value: 4, reachedOn: '2027-02-08' });
  });

  it('adds up only what is counted the same way', async () => {
    const p = await Person.make();
    const [book, notes, run] = [await p.habit({}), await p.habit({ name: 'Notes', target: 2 }), await p.habit({ name: 'Run', kind: 'MOVEMENT', unit: 'KM', target: 3 })];
    await expect(p.send('POST', '/routine/goals', { kind: 'REACH', title: 'x', itemIds: [book, run], target: 100, startDate: START })).rejects.toThrow('GOAL_UNITS_DIFFER');
    const { id } = await p.send<Goal>('POST', '/routine/goals', { kind: 'REACH', title: '100 pages', itemIds: [book, notes], target: 100, startDate: START });
    await p.tick(book, START, 12);
    await p.tick(notes, START, 3);
    expect((await p.goal(id)).value).toBe(15);
  });

  it('stands still while its habit is left out, and says for how long', async () => {
    const p = await Person.make();
    const read = await p.habit({});
    const v = await p.version('TRAVEL', 'Travel');
    await p.say(v, read, { as: 'OUT' });
    await p.turnOn(v, '2027-02-05', '2027-02-08');
    p.today = '2027-02-12';
    const { id } = await p.send<Goal>('POST', '/routine/goals', { kind: 'KEEP', title: 'x', itemId: read, target: 10, startDate: START, endDate: '2027-02-20' });
    expect((await p.goal(id)).pausedDays).toBe(4);
  });
});

describe('habits beyond worship', () => {
  it('are done by logging the thing itself, in the same unit', async () => {
    const p = await Person.make();
    const [run, sleep, water] = [await p.habit({ name: 'Run', kind: 'MOVEMENT', unit: 'KM', target: 5 }), await p.habit({ name: 'Sleep', kind: 'SLEEP', unit: 'MINUTES', target: 420 }), await p.habit({ name: 'Water', kind: 'FOOD', unit: 'COUNT', word: 'glasses', target: 8 })];
    const activity = (await p.send<{ id: string }[]>('GET', '/customization/fitness-activities'))[0]!.id;
    await p.send('POST', '/tracking/fitness', { date: START, fitnessActivityId: activity, quantity: 6, quantityUnit: 'km' });
    await p.send('POST', '/tracking/fitness', { date: START, fitnessActivityId: activity, quantity: 40, quantityUnit: 'minutes' });
    await p.send('POST', '/tracking/sleep', { date: START, bedtime: '2027-02-02T22:00:00.000Z', wakeupTime: '2027-02-03T05:30:00.000Z' });
    await p.tick(water, START, 3);
    const day = await p.day(START);
    const credits = await Promise.all([run, sleep, water].map(async (id) => creditDay(await p.item(id), START, day)!));
    expect(credits.map((c) => [c.amount, c.kept])).toEqual([[6, true], [450, true], [3, false]]);
    expect(await p.numbers(water, START, START)).toMatchObject({ unit: 'COUNT', word: 'glasses', amount: 3 });
    expect(await p.numbers(sleep, START, START)).toMatchObject({ amount: 450, kept: 1 });
  });
});

it('gives the screen and the reports the same answer for every day, in any order of switches, breaks and changes', async () => {
  let seed = 7;
  const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < (Number(process.env.ROUNDS) || 6); round++) {
    const p = await Person.make(`r${round}`);
    const habits = [await p.habit({}), await p.habit({ unit: 'TIMES', target: 1, perWeek: 1 + roll(6) }), await p.habit({ unit: 'TIMES', target: 1, days: [1, 3, 5] })];
    const versions = [await p.version(), await p.version('TRAVEL', 'Travel')];
    const asIs = new Map<string, string>();
    for (let n = 0; n < 30; n++) {
      const day = p.today;
      const habit = habits[roll(3)]!;
      const version = versions[roll(2)]!;
      switch (roll(8)) {
        case 0: await p.turnOn(version, day, addDays(day, roll(9))); break;
        case 1: await p.say(version, habit, roll(2) ? { as: 'OUT' } : { as: 'OWN', unit: 'TIMES', target: 1, ...(roll(2) ? { perWeek: 1 + roll(6) } : null) }); break;
        case 2: {
          const { excused } = await p.calendar();
          const open = excused.find((e) => e.endDate === null);
          await (open ? p.send('PUT', `/routine/excused/${open.id}`, { endDate: addDays(day, -1) }) : p.send('POST', '/routine/excused', { startDate: day }));
          break;
        }
        case 3: {
          const on = (await p.calendar()).switches.find((s) => s.startDate <= day && s.endDate! >= day);
          if (on) await p.send('PUT', `/routine/switches/${on.id}`, { endDate: addDays(day, -1) });
          break;
        }
        case 4: await p.send('PUT', `/routine/items/${habit}/plan`, { from: day, unit: 'TIMES', target: 1, ...(roll(2) ? { perWeek: 1 + roll(6) } : { days: [roll(7)] }) }); break;
        default: await p.tick(habit, day);
      }
      if (roll(2)) p.today = addDays(day, 1 + roll(2));
      // No day that has gone by is ever asked for something else
      for (const id of habits) {
        const item = await p.item(id);
        for (const d of eachDay(START, addDays(p.today, -1))) {
          const { endDate: _e, startDate: _s, versionId: _v, ...span } = spanOn(item, d) ?? { startDate: '', endDate: '' };
          const text = JSON.stringify(span);
          if (d < day) expect([d, text]).toEqual([d, asIs.get(id + d) ?? text]);
          asIs.set(id + d, text);
        }
      }
    }
    const end = addDays(p.today, -1);
    if (end < START) continue;
    for (const id of habits) {
      const item = await p.item(id);
      const row = await p.numbers(id, START, end);
      let kept = 0;
      for (const d of eachDay(START, end)) {
        const credit = creditDay(item, d, await p.day(d));
        if (credit?.planned && credit.kept) kept += 1;
        if (credit?.kept) expect(row!.keptDays).toContain(d);
      }
      expect(row?.kept ?? 0).toBe(kept);
      // A week never asks for more than its number
      for (const d of row?.askedDays ?? []) if (weekday(d) === 1) expect(row!.askedDays!.filter((x) => x >= d && x < addDays(d, 7)).length).toBeLessThanOrEqual(6);
    }
  }
}, 120_000);

it('two devices that each turned a version on end with the same days, and one at a time', async () => {
  const [a, b] = [await Person.make('a'), await Person.make('b')];
  const read = await a.habit({});
  const [ramadan, travel] = [await a.version(), await a.version('TRAVEL', 'Travel')];
  for (const name of a.ledger.names()) b.ledger.receive(name, a.ledger.record(name)!);
  await a.turnOn(ramadan, '2027-02-08', '2027-02-20');
  b.hour = 12;
  await b.turnOn(travel, '2027-02-10', '2027-02-12');
  await b.say(travel, read, { as: 'OUT' });
  await a.say(ramadan, read, OWN);
  const join = (to: Person, from: Map<string, object>) => {
    for (const [name, record] of from) to.ledger.receive(name, to.ledger.record(name) ? merged(to.ledger.record(name)!, record) : record);
    settle(to.ledger, []);
  };
  const all = (p: Person) => new Map(p.ledger.names().map((n) => [n, JSON.parse(JSON.stringify(p.ledger.record(n)!)) as object]));
  const [fromA, fromB] = [all(a), all(b)];
  join(a, fromB);
  join(b, fromA);
  expect(sizes(await a.item(read), '2027-02-07', '2027-02-21')).toBe('5 20 20 out out out 20 20 20 20 20 20 20 20 5');
  expect(await b.calendar()).toEqual(await a.calendar());
  expect(await b.item(read)).toEqual(await a.item(read));
});

describe('where a habit stands on Today', () => {
  it('is kept with the habit, can be left to the app again, and an older phone’s habit has nothing said', async () => {
    const p = await Person.make();
    const plain = await p.habit({});
    const said = await p.habit({ name: 'Visit my parents', ibadah: true });
    expect([(await p.item(plain)).ibadah, (await p.item(said)).ibadah]).toEqual([undefined, true]);
    await p.send('PUT', `/routine/items/${plain}`, { ibadah: true });
    await p.send('PUT', `/routine/items/${said}`, { ibadah: null });
    expect([(await p.item(plain)).ibadah, (await p.item(said)).ibadah]).toEqual([true, undefined]);
    // Another change leaves it as it is
    await p.send('PUT', `/routine/items/${plain}`, { name: 'Read slowly' });
    expect(await p.item(plain)).toMatchObject({ name: 'Read slowly', ibadah: true });
  });
});
