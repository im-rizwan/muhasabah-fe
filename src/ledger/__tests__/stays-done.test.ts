import type { Goal } from '@/api/routine';
import { creditDay } from '@/features/routine/credit';
import { plainText } from '../merge';
import { Person } from '../__testutils__/person';
import { all, D, join, sizes, sync, T } from '../__testutils__/two';
/** The days from before they were on side by side: kept, and counted as they were. */
Person.before = true;

/** What was done today stays done when its day gets another size, also when it was logged as itself; and a goal's moved last day leaves its own record alone. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

describe('verses in the Quran log, no tick', () => {
  const start = async () => {
    const p = await Person.make(T('08'));
    const read = await p.habit({ kind: 'QURAN', unit: 'VERSES', target: 5 }, D('01'));
    const goal = (await p.send<Goal>('POST', '/routine/goals', { kind: 'REACH', title: 'x', itemIds: [read], target: 100, startDate: D('01') })).id;
    const v = await p.version('TRAVEL', 'Travel');
    await p.send('POST', '/tracking/quran', { date: D('08'), surahNumber: 1, versesCount: 7, quranActivityTypeId: 'RECITATION' });
    const seen = async () => ({ value: (await p.goals()).find((g) => g.id === goal)!.value, kept: creditDay(await p.item(read), D('08'), await p.day(D('08')))?.kept });
    return { p, read, v, seen };
  };
  it.each([
    ['more verses', { as: 'OWN', unit: 'VERSES', target: 20 }],
    ['minutes', { as: 'OWN', unit: 'MINUTES', target: 10 }],
    ['left out', { as: 'OUT' }],
  ])('a version that says %s, turned on after it was read', async (_, body) => {
    const { p, read, v, seen } = await start();
    await p.say(v, read, body, D('08'));
    expect(await seen()).toEqual({ value: 7, kept: true });
    await p.turnOn(v, D('08'), D('12'));
    expect(await seen()).toEqual({ value: 7, kept: true });
    // Nothing is shown as ticked, and the days after have the size of the version
    expect((await p.day(D('08'))).routine).toEqual([]);
    expect((await p.send<{ days: { counts: object }[] }>('GET', '/tracking/summary/days', undefined, { startDate: D('08'), endDate: D('08') })).days[0]!.counts).not.toHaveProperty('routine');
    expect(await sizes(p, read, '09', '09')).toBe(body.as === 'OUT' ? 'out' : String((body as { target: number }).target));
    // Ended the same day: as it was
    await p.send('DELETE', `/routine/switches/${(await p.calendar()).switches[0]!.id}`);
    expect(await seen()).toEqual({ value: 7, kept: true });
    expect(await sizes(p, read, '08', '09')).toBe('5 5');
  });
  it('nothing done, nothing written down', async () => {
    const p = await Person.make(T('08'));
    const read = await p.habit({ kind: 'QURAN', unit: 'VERSES', target: 5 }, D('01'));
    const v = await p.version();
    await p.turnOn(v, D('08'), D('12'));
    await p.say(v, read, { as: 'OWN', unit: 'VERSES', target: 20 }, D('08'));
    expect(p.ledger.record(`day/${D('08')}`)).toBeUndefined();
  });
});

describe('ticks', () => {
  it('a day that isn’t done yet gets the new size, with what was done so far', async () => {
    const p = await Person.make(T('08'));
    const read = await p.habit({}, D('01'));
    const v = await p.version();
    await p.say(v, read, { as: 'OWN', unit: 'PAGES', target: 20 }, D('08'));
    await p.tick(read, D('08'), 2);
    await p.turnOn(v, D('08'), D('12'));
    expect(creditDay(await p.item(read), D('08'), await p.day(D('08')))).toMatchObject({ amount: 2, target: 20, kept: false });
  });
  it('unticked, the day keeps the size it was settled at, so that Undo is Undo', async () => {
    const p = await Person.make(T('08'));
    const read = await p.habit({}, D('01'));
    const v = await p.version();
    await p.say(v, read, { as: 'OWN', unit: 'PAGES', target: 20 }, D('08'));
    await p.tick(read, D('08'), 5);
    await p.turnOn(v, D('08'), D('12'));
    expect(await sizes(p, read, '07', '09')).toBe('5 5 20');
    await p.tick(read, D('08'), 6);
    expect(await sizes(p, read, '07', '09')).toBe('5 5 20');
    await p.tick(read, D('08'), 0);
    expect(await sizes(p, read, '07', '09')).toBe('5 5 20');
  });
});

/** 74. The box of a goal is hardly ever written, so moving its last day after excused days must not write it. */
describe('a goal whose last day is moved for the days it stood still', () => {
  const start = async (name = 'a') => {
    const p = await Person.make(T('01'), name);
    const read = await p.habit({}, D('01'));
    const g = (await p.send<Goal>('POST', '/routine/goals', { kind: 'REACH', title: 'x', itemIds: [read], target: 100, startDate: D('01'), endDate: D('20') })).id;
    return { p, read, g, box: () => plainText(p.ledger.record(`goal/${g}`)), goal: async () => (await p.goals()).find((x) => x.id === g)! };
  };
  const excuse = async (p: Person, from: string, to: string) => {
    p.at = T(from);
    const { excused } = await p.send<{ excused: { id: string; endDate: string | null }[] }>('POST', '/routine/excused', { startDate: D(from) });
    p.at = T(to);
    await p.send('PUT', `/routine/excused/${excused.find((e) => e.endDate === null)!.id}`, { endDate: D(to) });
  };
  const moveEnd = (p: Person, g: string, endDate: string, movedFor: number) => p.send<Goal>('PUT', `/routine/goals/${g}`, { endDate: D(endDate), movedFor });

  it('its own record stays as it was, twice over', async () => {
    const { p, g, box, goal } = await start();
    const was = box();
    await excuse(p, '02', '04');
    expect(await goal()).toMatchObject({ endDate: D('20'), pausedDays: 3 });
    expect(await moveEnd(p, g, '23', 3)).toMatchObject({ endDate: D('23') });
    expect(await goal()).not.toHaveProperty('pausedDays');
    await excuse(p, '06', '07');
    expect(await goal()).toMatchObject({ endDate: D('23'), pausedDays: 2 });
    await moveEnd(p, g, '25', 2);
    expect(await goal()).toMatchObject({ endDate: D('25') });
    expect(await goal()).not.toHaveProperty('pausedDays');
    expect(box()).toBe(was);
  });
  it('changed afterwards, it keeps the day it was moved to, and one chosen anew holds', async () => {
    const { p, g, goal } = await start();
    await excuse(p, '02', '04');
    await moveEnd(p, g, '23', 3);
    await p.send('PUT', `/routine/goals/${g}`, { title: 'y' });
    expect(await goal()).toMatchObject({ title: 'y', endDate: D('23') });
    expect(await goal()).not.toHaveProperty('pausedDays');
    await p.send('PUT', `/routine/goals/${g}`, { endDate: D('20') });
    expect(await goal()).toMatchObject({ endDate: D('20') });
  });
  it('moved on one device and another title given on the other: both hold', async () => {
    const { p, g, goal } = await start();
    const b = await Person.make(T('01', '10'), 'b');
    await excuse(p, '02', '04');
    join(b, all(p));
    p.at = b.at = T('05');
    await moveEnd(p, g, '23', 3);
    await b.send('PUT', `/routine/goals/${g}`, { title: 'y' });
    sync(p, b);
    expect(await goal()).toMatchObject({ title: 'y', endDate: D('23') });
    expect(await b.goals()).toEqual(await p.goals());
  });
});
