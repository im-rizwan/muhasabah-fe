import '@/smoke/__testutils__/mocks';
/** What an independent review found by trying to break versions, excused days and habits so many times a week. Each was wrong once. */
import { nextSteps } from '@/features/rhythm/next';
import { addDays, eachDay } from '@/features/rhythm/dates';
import { creditDay, spanOn } from '@/features/routine/credit';
import { weekWords, oneOf, routineOn, doneOf } from '@/features/routine/logic';
import type { RoutineItem } from '@/api/routine';
import { merged } from '@/ledger/merge';
import { settle } from '@/ledger/settle';
import { hijriFor } from '@/features/shared/hijri';
import { ramadan } from '@/features/routine/versions';
import { firstDates } from '@/features/routine/ui/SwitchSheets';
import { Person } from '../__testutils__/person';
/** The days from before they were on side by side: kept, and counted as they were. */
Person.before = true;

jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const sizes = (item: RoutineItem, from: string, to: string) => eachDay(from, to).map((d) => { const s = spanOn(item, d); return s ? (s.excused ? 'x' : s.target) : 'out'; }).join(' ');
const OWN = { as: 'OWN', unit: 'PAGES', target: 20 };
const FIVE = ['FAJR', 'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'];
const next = async (p: Person, start: string, end: string, today: string, before?: [string, string]) => {
  const data = await p.insights(start, end, today);
  const b = before ? await p.insights(before[0], before[1], today) : undefined;
  const passed = eachDay(start, end < today ? end : today).length;
  return nextSteps({ data, days: data.days, before: b, beforeWords: 'before', items: await p.items(), goals: await p.goals(), today, firstDay: '2026-12-01', passed });
};

describe('deleting the version that is on, by the clock of the person', () => {
  it('just after midnight in Karachi (+5): yesterday stays as it was', async () => {
    const p = await Person.make('2027-02-05T09:00:00Z');
    const read = await p.habit({}, '2027-02-05');
    const v = await p.version();
    await p.say(v, read, OWN, '2027-02-05');
    await p.turnOn(v, '2027-02-06', '2027-02-20');
    // Local: Thursday 11 February 00:30
    p.at = '2027-02-10T19:30:00Z';
    await p.send('DELETE', `/routine/versions/${v}`, { from: '2027-02-11' });
    expect(sizes(await p.item(read), '2027-02-06', '2027-02-12')).toBe('20 20 20 20 20 5 5');
  });
  it('in the evening in New York (-5): the usual is back today', async () => {
    const p = await Person.make('2027-02-05T17:00:00Z');
    const read = await p.habit({}, '2027-02-05');
    const v = await p.version();
    await p.say(v, read, OWN, '2027-02-05');
    await p.turnOn(v, '2027-02-06', '2027-02-20');
    // Local: Wednesday 10 February 20:00
    p.at = '2027-02-11T01:00:00Z';
    await p.send('DELETE', `/routine/versions/${v}`, { from: '2027-02-10' });
    expect(sizes(await p.item(read), '2027-02-06', '2027-02-12')).toBe('20 20 20 20 5 5 5');
  });
});

describe('excused days', () => {
  it('turned on by mistake the day after some ended, then removed: the earlier ones stay excused', async () => {
    const p = await Person.make('2027-02-01T09:00:00Z');
    const read = await p.habit({}, '2027-02-01');
    const { excused } = await p.send<any>('POST', '/routine/excused', { startDate: '2027-02-02' });
    p.at = '2027-02-08T09:00:00Z';
    await p.send('PUT', `/routine/excused/${excused[0].id}`, { endDate: '2027-02-07' });
    const again = await p.send<any>('POST', '/routine/excused', { startDate: '2027-02-08' });
    const on = again.excused.find((e: any) => e.endDate === null);
    // What "Remove these days, if they were turned on by mistake" sends
    await p.send('PUT', `/routine/excused/${on.id}`, { endDate: addDays(on.startDate, -1) });
    expect(sizes(await p.item(read), '2027-02-01', '2027-02-08')).toBe('5 x x x x x x 5');
  });
  it('started on two devices, ended on one: they are over', async () => {
    const [a, b] = [await Person.make('2027-02-01T09:00:00Z', 'a'), await Person.make('2027-02-01T10:00:00Z', 'b')];
    const read = await a.habit({}, '2027-02-01');
    for (const n of a.ledger.names()) b.ledger.receive(n, a.ledger.record(n)!);
    await a.send('POST', '/routine/excused', { startDate: '2027-02-01' });
    await b.send('POST', '/routine/excused', { startDate: '2027-02-01' });
    for (const n of b.ledger.names()) a.ledger.receive(n, a.ledger.record(n) ? merged(a.ledger.record(n)!, b.ledger.record(n)!) : b.ledger.record(n)!);
    settle(a.ledger, []);
    a.at = '2027-02-05T09:00:00Z';
    const { excused } = await a.calendar();
    const on = excused.find((e) => e.startDate <= '2027-02-05' && e.endDate === null)!;
    await a.send('PUT', `/routine/excused/${on.id}`, { endDate: '2027-02-04' });
    expect(sizes(await a.item(read), '2027-02-01', '2027-02-05')).toBe('x x x x 5');
  });
});

describe('one version inside another', () => {
  it('Travel turned on by mistake in Ramadan and taken off at once leaves Ramadan whole', async () => {
    const p = await Person.make('2027-02-08T09:00:00Z');
    const read = await p.habit({}, '2027-02-08');
    const [r, t] = [await p.version(), await p.version('TRAVEL', 'Travel')];
    await p.say(r, read, OWN, '2027-02-08');
    await p.turnOn(r, '2027-02-08', '2027-02-28');
    p.at = '2027-02-10T09:00:00Z';
    const { switches } = await p.turnOn(t, '2027-02-10', '2027-02-16');
    const row = switches.find((s) => s.versionId === t)!;
    await p.send('PUT', `/routine/switches/${row.id}`, { endDate: '2027-02-09' });
    expect(sizes(await p.item(read), '2027-02-08', '2027-02-18')).toBe('20 20 20 20 20 20 20 20 20 20 20');
  });
});

describe('Rhythm’s one thing to try', () => {
  it('never says a thing asked 3 times a week and done 3 times a week is hard', async () => {
    const p = await Person.make('2026-12-07T09:00:00Z');
    const gym = await p.habit({ name: 'Gym', unit: 'MINUTES', target: 30, perWeek: 3 }, '2026-12-07');
    p.at = '2026-12-21T09:00:00Z';
    for (const d of ['07', '09', '11', '14', '16', '18']) await p.tick(gym, `2026-12-${d}`, 30);
    const got = await next(p, '2026-12-01', '2026-12-31', '2026-12-21');
    expect(got).toEqual([]);
  });
  it('says nothing of excused days: not of a habit', async () => {
    const p = await Person.make('2026-12-01T09:00:00Z');
    const read = await p.habit({ unit: 'PAGES', target: 5 }, '2026-12-01');
    p.at = '2026-12-14T09:00:00Z';
    for (const d of eachDay('2026-12-01', '2026-12-05')) await p.tick(read, d, 5);
    await p.send('POST', '/routine/excused', { startDate: '2026-12-06' });
    p.at = '2026-12-18T09:00:00Z';
    expect((await p.insights('2026-12-01', '2026-12-31', '2026-12-18')).routine!.items[0]).toMatchObject({ planned: 5, kept: 5 });
    const got = await next(p, '2026-12-01', '2026-12-31', '2026-12-18');
    expect(got).toEqual([]);
  });
  it('says nothing of excused days: not of a prayer', async () => {
    const p = await Person.make('2026-12-01T09:00:00Z');
    await p.habit({ name: 'The five prayers', kind: 'PRAYERS', unit: 'PRAYERS', prayers: FIVE }, '2026-12-01');
    p.at = '2026-12-13T09:00:00Z';
    for (const d of eachDay('2026-12-01', '2026-12-05')) for (const n of FIVE) await p.pray(d, n);
    await p.send('POST', '/routine/excused', { startDate: '2026-12-06' });
    p.at = '2026-12-13T20:00:00Z';
    expect(await next(p, '2026-12-01', '2026-12-31', '2026-12-13')).toEqual([]);
  });
  it('never calls someone on excused days back to prayer', async () => {
    const p = await Person.make('2026-12-01T09:00:00Z');
    await p.habit({ name: 'The five prayers', kind: 'PRAYERS', unit: 'PRAYERS', prayers: FIVE }, '2026-12-01');
    for (const d of eachDay('2026-12-07', '2026-12-10')) { p.at = `${d}T21:00:00Z`; for (const n of FIVE) await p.pray(d, n); }
    p.at = '2026-12-14T09:00:00Z';
    await p.send('POST', '/routine/excused', { startDate: '2026-12-14' });
    p.at = '2026-12-20T09:00:00Z';
    expect(await next(p, '2026-12-14', '2026-12-20', '2026-12-20', ['2026-12-07', '2026-12-13'])).toEqual([]);
  });
  it('says nothing of days a version left it out', async () => {
    const p = await Person.make('2026-12-01T09:00:00Z');
    const read = await p.habit({}, '2026-12-01');
    const v = await p.version('TRAVEL', 'Travel');
    await p.say(v, read, { as: 'OUT' }, '2026-12-01');
    await p.turnOn(v, '2026-12-05', '2026-12-16');
    p.at = '2026-12-17T09:00:00Z';
    for (const d of eachDay('2026-12-01', '2026-12-04')) await p.tick(read, d, 5);
    expect(await next(p, '2026-12-01', '2026-12-31', '2026-12-17')).toEqual([]);
  });
});

describe('so many times a week', () => {
  it('begun on a Sunday: nothing is held against that day, and done it counts', async () => {
    // Sunday 14 February 2027
    const p = await Person.make('2027-02-14T09:00:00Z');
    const gym = await p.habit({ name: 'Gym', unit: 'TIMES', target: 1, perWeek: 3 }, '2027-02-14');
    const open = creditDay(await p.item(gym), '2027-02-14', await p.day('2027-02-14'))!;
    await p.tick(gym, '2027-02-14');
    const done = creditDay(await p.item(gym), '2027-02-14', await p.day('2027-02-14'))!;
    p.at = '2027-02-15T09:00:00Z';
    const row = (await p.insights('2027-02-08', '2027-02-14', '2027-02-15')).routine!.items[0];
    expect({ before: weekWords(open), planned: open.planned, after: weekWords(done), rhythm: [row?.kept, row?.planned] }).toEqual({ before: null, planned: false, after: '1 time this week', rhythm: [1, 1] });
  });
  it('goes from 3 to 4 times in the middle: what was done this week still counts', async () => {
    const p = await Person.make('2027-02-08T09:00:00Z');
    const gym = await p.habit({ name: 'Gym', unit: 'TIMES', target: 1, perWeek: 3 }, '2027-02-08');
    await p.tick(gym, '2027-02-08');
    p.at = '2027-02-09T09:00:00Z';
    await p.tick(gym, '2027-02-09');
    p.at = '2027-02-10T09:00:00Z';
    await p.send('PUT', `/routine/items/${gym}/plan`, { from: '2027-02-10', unit: 'TIMES', target: 1, perWeek: 4 });
    expect(weekWords(creditDay(await p.item(gym), '2027-02-10', await p.day('2027-02-10'))!)).toBe('2 of 4 this week');
  });
});

describe('own words', () => {
  it('a corrected spelling keeps the goal going', async () => {
    const p = await Person.make('2027-02-08T09:00:00Z');
    const w = await p.habit({ name: 'Water', kind: 'FOOD', unit: 'COUNT', word: 'glases', target: 8 }, '2027-02-08');
    await p.send('POST', '/routine/goals', { kind: 'REACH', title: '100 glasses', itemIds: [w], target: 100, startDate: '2027-02-08' });
    await p.tick(w, '2027-02-08', 8);
    p.at = '2027-02-09T09:00:00Z';
    await p.send('PUT', `/routine/items/${w}/plan`, { from: '2027-02-09', unit: 'COUNT', word: 'glasses', target: 8 });
    await p.tick(w, '2027-02-09', 8);
    const total = (await p.insights('2027-02-08', '2027-02-14', '2027-02-10')).routine!.items[0]!.amount;
    expect([(await p.goals())[0]!.value, total]).toEqual([16, 16]);
  });
  it.each([['exercises', 'exercise'], ['verses', 'verse'], ['phrases', 'phrase'], ['calories', 'calorie'], ['cookies', 'cookie'], ['courses', 'course'], ['glasses', 'glass'], ['stories', 'story'], ['ders', 'ders'], ['Kurs', 'Kurs'], ['series', 'series']])('one of %s', (many, one) => {
    expect(oneOf(many)).toBe(one);
  });
});

it('a thing only in a version is not left over as "paused" when the version goes', async () => {
  const p = await Person.make('2027-02-08T09:00:00Z');
  const v = await p.version();
  await p.turnOn(v, '2027-02-08', '2027-02-20');
  const t = await p.habit({ name: 'Tarawih', target: 1, onlyIn: v }, '2027-02-08');
  await p.tick(t, '2027-02-08', 1);
  p.at = '2027-02-10T09:00:00Z';
  await p.send('DELETE', `/routine/versions/${v}`, { from: '2027-02-10' });
  const item = await p.item(t);
  expect({ onlyIn: item.onlyIn, archived: item.archivedAt !== null, last: item.usual?.endDate }).toEqual({ onlyIn: undefined, archived: true, last: '2027-02-07' });
});

it('ended on one device while another changed the version: it is over', async () => {
  const [a, b] = [await Person.make('2027-02-08T09:00:00Z', 'a'), await Person.make('2027-02-08T09:00:00Z', 'b')];
  const read = await a.habit({}, '2027-02-08');
  const v = await a.version('TRAVEL', 'Travel');
  const { switches } = await a.turnOn(v, '2027-02-08', '2027-02-20');
  for (const n of a.ledger.names()) b.ledger.receive(n, a.ledger.record(n)!);
  b.at = '2027-02-10T09:00:00Z';
  await b.say(v, read, OWN, '2027-02-10');
  a.at = '2027-02-10T12:00:00Z';
  await a.send('PUT', `/routine/switches/${switches[0]!.id}`, { endDate: '2027-02-09' });
  for (const n of b.ledger.names()) a.ledger.receive(n, a.ledger.record(n) ? merged(a.ledger.record(n)!, b.ledger.record(n)!) : b.ledger.record(n)!);
  settle(a.ledger, []);
  expect(sizes(await a.item(read), '2027-02-08', '2027-02-12')).toBe('5 5 5 5 5');
});

it('a goal does not say it stood still on excused days it was done on', async () => {
  const p = await Person.make('2027-02-01T09:00:00Z');
  const read = await p.habit({}, '2027-02-01');
  await p.send('POST', '/routine/goals', { kind: 'KEEP', title: 'x', itemIds: [read], target: 10, startDate: '2027-02-01', endDate: '2027-02-20' });
  await p.send('POST', '/routine/excused', { startDate: '2027-02-02' });
  p.at = '2027-02-06T09:00:00Z';
  for (const d of eachDay('2027-02-01', '2027-02-06')) await p.tick(read, d, 5);
  expect((await p.goals())[0]).toMatchObject({ value: 6 });
  expect((await p.goals())[0]!.pausedDays ?? 0).toBe(0);
});

it('a past day’s page and Rhythm say the same of a thing asked so many times a week', async () => {
  const p = await Person.make('2027-02-08T09:00:00Z');
  const read = await p.habit({}, '2027-02-08');
  const gym = await p.habit({ name: 'Gym', unit: 'TIMES', target: 1, perWeek: 3 }, '2027-02-08');
  p.at = '2027-02-15T09:00:00Z';
  for (const d of eachDay('2027-02-08', '2027-02-14')) await p.tick(read, d, 5);
  for (const d of ['2027-02-10', '2027-02-11', '2027-02-12']) await p.tick(gym, d, 1);
  const days = (await p.insights('2027-02-08', '2027-02-14', '2027-02-15')).days;
  const items = await p.items();
  const page: string[] = []; const rhythm: string[] = [];
  for (const d of eachDay('2027-02-08', '2027-02-14')) {
    const { done, of } = doneOf(routineOn(items, d, await p.day(d)));
    page.push(`${done}/${of}`);
    const r = days.find((x) => x.date === d)!;
    rhythm.push(`${r.routineKept}/${r.routinePlanned}`);
  }
  expect(page).toEqual(rhythm);
});
it('versions keep a unit that fits the kind', async () => {
  const p = await Person.make('2027-02-08T09:00:00Z');
  const fast = await p.habit({ kind: 'FASTING', name: 'Fast', unit: 'TIMES', target: 1 }, '2027-02-08');
  const v = await p.version();
  await expect(p.say(v, fast, { as: 'OWN', unit: 'KM', target: 3 }, '2027-02-08')).rejects.toThrow();
});

it('Ramadan is offered right on every day of six years', () => {
  const bad: string[] = [];
  for (const d of eachDay('2026-12-01', '2032-12-31')) {
    const r = ramadan(d);
    if (hijriFor(r.startDate).month !== 9 || hijriFor(r.startDate).day !== 1 || hijriFor(r.endDate).month !== 9 || hijriFor(addDays(r.endDate, 1)).month !== 10 || r.endDate < d) bad.push(`${d} ${r.startDate} ${r.endDate}`);
  }
  expect(bad).toEqual([]);
  // Out of season too it's Ramadan that is offered, not a month from today
  expect(firstDates('RAMADAN', '2027-04-20')).toEqual({ startDate: ramadan('2027-04-20').startDate, endDate: ramadan('2027-04-20').endDate });
});


it('a goal in pages stands still, and says so, while a version counts minutes', async () => {
  const p = await Person.make('2027-02-08T09:00:00Z');
  const read = await p.habit({}, '2027-02-08');
  const v = await p.version();
  await p.say(v, read, { as: 'OWN', unit: 'MINUTES', target: 10 }, '2027-02-08');
  await p.send('POST', '/routine/goals', { kind: 'REACH', title: '100 pages', itemIds: [read], target: 100, startDate: '2027-02-08' });
  await p.turnOn(v, '2027-02-08', '2027-02-10');
  p.at = '2027-02-12T09:00:00Z';
  expect((await p.goals())[0]).toMatchObject({ value: 0, pausedDays: 3 });
});
