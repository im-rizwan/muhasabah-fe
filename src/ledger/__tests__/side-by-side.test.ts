import { creditDay, spanOn } from '@/features/routine/credit';
import { addDays, eachDay } from '@/features/rhythm/dates';
import { othersOn, whenOn } from '@/features/routine/versions';
import type { Day } from '@/features/shared/dates';
import { asksAll } from '../calendar';
import { BEFORE, Person } from '../__testutils__/person';
import { all, D, join, OWN, sizes, sync, T, text } from '../__testutils__/two';

/** One main routine that nothing takes from, and any number of others on beside it: through the app's own server, as the screens ask. */
jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
const TIMES = { unit: 'TIMES', target: 1 };
const on = (p: Person, versionId: string, startDate: Day, endDate: Day | null = null) => p.send('POST', '/routine/switches', { versionId, startDate, endDate });
const other = (p: Person, name: string) => p.version('OWN', name);
const routines = (p: Person, id: string, ids: string[], from: Day) => p.send('PUT', `/routine/items/${id}/routines`, { from, in: ids });
const names = async (p: Person, day: Day) => othersOn(await p.calendar(), day).map((o) => o.version.name);

describe('beside the main routine', () => {
  it('any number are on at once, each to its own last day or with none', async () => {
    const p = await Person.make(T('03'));
    const read = await p.habit({}, D('03'));
    const [skin, night, exams] = [await other(p, 'Skin care'), await other(p, 'Tahajjud'), await other(p, 'Exams')];
    const cream = await p.habit({ name: 'Cream', ...TIMES, onlyIn: skin }, D('03'));
    const pray = await p.habit({ name: 'Tahajjud', ...TIMES, onlyIn: night }, D('03'));
    const study = await p.habit({ name: 'Study', ...TIMES, onlyIn: exams }, D('03'));
    await on(p, skin, D('03'));
    await on(p, night, D('04'), D('06'));
    await on(p, exams, D('05'), D('08'));
    expect(await names(p, D('05'))).toEqual(['Skin care', 'Tahajjud', 'Exams']);
    expect(await sizes(p, read, '03', '10')).toBe('5 5 5 5 5 5 5 5');
    expect(await sizes(p, cream, '03', '10')).toBe('1 1 1 1 1 1 1 1');
    expect(await sizes(p, pray, '03', '10')).toBe('out 1 1 1 out out out out');
    expect(await sizes(p, study, '03', '10')).toBe('out out 1 1 1 1 out out');
  });

  it('nothing makes the main one smaller, or leaves something of it out', async () => {
    const p = await Person.make(T('03'));
    const [read, walk] = [await p.habit({}, D('03')), await p.habit({ name: 'Walk', target: 3 }, D('03'))];
    const v = await p.version('TRAVEL', 'Travel');
    await p.say(v, read, OWN(2), D('03'));
    await p.say(v, walk, { as: 'OUT' }, D('03'));
    await on(p, v, D('03'), D('05'));
    expect(await sizes(p, read, '03', '07')).toBe('5 5 5 5 5');
    expect(await sizes(p, walk, '03', '07')).toBe('3 3 3 3 3');
  });

  it('a habit in two of them is there once, at what the one that asks more asks', async () => {
    const p = await Person.make(T('03'));
    const read = await p.habit({}, D('03'));
    const [ramadan, exams] = [await p.version(), await other(p, 'Exams')];
    await p.say(ramadan, read, OWN(20), D('03'));
    await p.say(exams, read, OWN(10), D('03'));
    await on(p, ramadan, D('04'), D('06'));
    await on(p, exams, D('05'), D('08'));
    expect(await sizes(p, read, '03', '10')).toBe('5 20 20 20 10 10 5 5');
    expect((await p.items()).filter((i) => i.name === 'Read')).toHaveLength(1);
    // Done once, it is done for both, and counted once
    p.at = T('05');
    await p.tick(read, D('05'), 20);
    const rhythm = (await p.insights(D('05'), D('05'), D('05'))).routine!;
    expect(rhythm.items).toHaveLength(1);
    expect(rhythm.items[0]).toMatchObject({ planned: 1, kept: 1, amount: 20 });
  });

  it('other days that aren’t at least the main one’s don’t count', async () => {
    const p = await Person.make(T('03'));
    const read = await p.habit({}, D('03'));
    const v = await other(p, 'Mondays');
    await p.say(v, read, OWN(20, { days: [1] }), D('03'));
    await on(p, v, D('03'));
    expect(await sizes(p, read, '03', '09')).toBe('5 5 5 5 5 5 5');
  });

  it('a habit goes from one to another, to two of them and to the main one, and keeps its days', async () => {
    const p = await Person.make(T('03'));
    const [skin, night] = [await other(p, 'Skin care'), await other(p, 'Tahajjud')];
    await on(p, skin, D('03'));
    const id = await p.habit({ name: 'Cream', ...TIMES, target: 2, onlyIn: skin }, D('03'));
    p.at = T('05');
    await routines(p, id, [skin, night], D('05'));
    expect((await p.calendar()).versions.map((v) => v.items.map((i) => [i.only, i.plan?.target]))).toEqual([[[true, 2]], [[true, 2]]]);
    expect(await sizes(p, id, '03', '06')).toBe('2 2 2 2');
    await routines(p, id, [], D('05'));
    expect((await p.item(id)).onlyIn).toBeUndefined();
    await p.send('PUT', `/routine/switches/${(await p.calendar()).switches[0]!.id}`, { endDate: D('04') });
    expect(await sizes(p, id, '03', '06')).toBe('2 2 2 2');
    // And out of the main one again: with that other one off, it isn't asked
    p.at = T('06');
    await routines(p, id, [night], D('06'));
    expect((await p.item(id)).onlyIn).toBe(night);
    expect(await sizes(p, id, '03', '07')).toBe('2 2 2 out out');
  });

  it('what was taken out comes back to the ones it was in, and not to one it had left before', async () => {
    const p = await Person.make(T('03'));
    const [skin, night, exams] = [await other(p, 'Skin care'), await other(p, 'Tahajjud'), await other(p, 'Exams')];
    const id = await p.habit({ name: 'Cream', ...TIMES, onlyIn: skin }, D('03'));
    await routines(p, id, [skin, night, exams], D('03'));
    p.at = T('04');
    await routines(p, id, [skin, night], D('04'));
    p.at = T('05');
    await p.send('POST', `/routine/items/${id}/archive`, { from: D('05') });
    expect((await p.calendar()).versions.flatMap((v) => v.items)).toEqual([]);
    await p.send('POST', `/routine/items/${id}/unarchive`, { from: D('05') });
    expect((await p.calendar()).versions.filter((v) => v.items.length).map((v) => v.name)).toEqual(['Skin care', 'Tahajjud']);
    expect((await p.item(id)).onlyIn).toBe(skin);
  });

  it('one removed takes only what was nowhere else along', async () => {
    const p = await Person.make(T('03'));
    const [skin, night] = [await other(p, 'Skin care'), await other(p, 'Tahajjud')];
    const cream = await p.habit({ name: 'Cream', ...TIMES, onlyIn: skin }, D('03'));
    const both = await p.habit({ name: 'Water', ...TIMES, onlyIn: skin }, D('03'));
    await routines(p, both, [skin, night], D('03'));
    await on(p, skin, D('03'));
    await on(p, night, D('03'));
    p.at = T('05');
    await p.send('DELETE', `/routine/versions/${skin}`, { from: D('05') });
    expect((await p.item(cream)).archivedAt).not.toBeNull();
    expect((await p.item(both)).archivedAt).toBeNull();
    expect(await sizes(p, cream, '03', '06')).toBe('1 1 out out');
    expect(await sizes(p, both, '03', '06')).toBe('1 1 1 1');
  });

  it('turned off in the middle of a day, what was done that day counts', async () => {
    const p = await Person.make(T('03'));
    const skin = await other(p, 'Skin care');
    const cream = await p.habit({ name: 'Cream', ...TIMES, onlyIn: skin }, D('03'));
    await on(p, skin, D('03'));
    p.at = T('05');
    await p.tick(cream, D('05'));
    await p.send('PUT', `/routine/switches/${(await p.calendar()).switches[0]!.id}`, { endDate: D('04') });
    expect(await names(p, D('05'))).toEqual([]);
    expect(creditDay(await p.item(cream), D('05'), await p.day(D('05')))).toMatchObject({ kept: true, planned: false });
    expect(await sizes(p, cream, '06', '07')).toBe('out out');
  });
});

describe('with no end', () => {
  it('goes on for years, and a last day can be given and taken away', async () => {
    const p = await Person.make(T('03'));
    const v = await other(p, 'Skin care');
    const id = await p.habit({ name: 'Cream', ...TIMES, onlyIn: v }, D('03'));
    await on(p, v, D('03'));
    const row = async () => (await p.calendar()).switches[0]!;
    expect(await row()).toMatchObject({ startDate: D('03'), endDate: null });
    // An app before this one reads a last day, as far ahead as it takes one
    expect(p.ledger.calendar.get('me')!.switches[0]).toMatchObject({ end: addDays(D('03'), 365), open: addDays(D('03'), 365) });
    expect(spanOn(await p.item(id), '2029-06-01')).toMatchObject({ target: 1 });
    p.at = '2028-05-01T09:00:00Z';
    await p.send('PUT', `/routine/switches/${(await row()).id}`, { endDate: '2028-05-10' });
    expect(await row()).toMatchObject({ startDate: D('03'), endDate: '2028-05-10' });
    expect(spanOn(await p.item(id), '2028-05-11')).toBeNull();
    await p.send('PUT', `/routine/switches/${(await row()).id}`, { endDate: null });
    expect(await row()).toMatchObject({ endDate: null });
    expect(p.ledger.calendar.get('me')!.switches[0]!.end).toBe(addDays('2028-05-01', 365));
  });

  it('removed with the routine after more than a year, it is off', async () => {
    const p = await Person.make(T('03'));
    const v = await other(p, 'Skin care');
    const id = await p.habit({ name: 'Cream', ...TIMES, onlyIn: v }, D('03'));
    await on(p, v, D('03'));
    p.at = '2028-06-01T09:00:00Z';
    await p.send('DELETE', `/routine/versions/${v}`, { from: '2028-06-01' });
    expect(spanOn(await p.item(id), '2028-05-31')).toMatchObject({ target: 1 });
    expect(spanOn(await p.item(id), '2028-06-01')).toBeNull();
  });

  it('says so in words', () => {
    const row = (startDate: Day, endDate: Day | null) => whenOn({ id: 'x', versionId: 'v', startDate, endDate }, D('05'));
    expect([row(D('03'), null), row(D('03'), D('08')), row(D('03'), D('05')), row(D('08'), null), row(D('08'), D('09')), row(D('08'), D('08')), whenOn(null, D('05'))]).toEqual([
      'On', 'On until 8 February', 'On, today is its last day', 'Starts on 8 February', 'From 8 February to 9 February', 'On 8 February', 'Off',
    ]);
  });
});

/** As an app before this one leaves it: one took the main one's place, and nothing says from when they are side by side. */
async function updated(at: string) {
  const p = await Person.make(T('03'));
  p.ledger.calendar.set('me', BEFORE);
  const [read, walk] = [await p.habit({}, D('03')), await p.habit({ name: 'Walk', target: 3 }, D('03'))];
  const [travel, skin] = [await p.version('TRAVEL', 'Travel'), await other(p, 'Skin care')];
  const cream = await p.habit({ name: 'Cream', ...TIMES, onlyIn: skin }, D('03'));
  await p.say(travel, read, OWN(2), D('03'));
  await p.say(travel, walk, { as: 'OUT' }, D('03'));
  await p.turnOn(skin, D('03'), D('20'));
  await p.turnOn(travel, D('04'), D('12'));
  p.at = at;
  return { p, read, walk, cream, travel, skin, update: () => p.ledger.calendar.set('me', { ...p.ledger.calendar.get('me')!, beside: undefined }) };
}

describe('someone whose routine was replaced when they update', () => {
  it('has the main one back from that day, and the days before as they were', async () => {
    const { p, read, walk, cream, update } = await updated(T('06'));
    const was = [await sizes(p, read, '03', '05'), await sizes(p, walk, '03', '05'), await sizes(p, cream, '03', '05')];
    expect(was).toEqual(['5 2 2', '3 out out', '1 out out']);
    update();
    expect(await sizes(p, read, '03', '08')).toBe('5 2 2 5 5 5');
    expect(await sizes(p, walk, '03', '08')).toBe('3 out out 3 3 3');
    // The one that was waiting under it is on again too
    expect(await sizes(p, cream, '03', '08')).toBe('1 out out 1 1 1');
    expect(await names(p, D('05'))).toEqual(['Travel']);
    expect(await names(p, D('06'))).toEqual(['Travel', 'Skin care']);
    expect((await p.calendar()).beside).toBe(D('06'));
    // It is settled once
    p.at = T('08');
    expect((await p.calendar()).beside).toBe(D('06'));
  });

  it('keeps what was done that day before the update', async () => {
    const { p, read, update } = await updated(T('06'));
    await p.tick(read, D('06'), 2);
    update();
    await p.calendar();
    expect(creditDay(await p.item(read), D('06'), await p.day(D('06')))).toMatchObject({ kept: true, amount: 2, target: 2 });
    expect(await sizes(p, read, '06', '08')).toBe('2 5 5');
  });

  it('on two phones updated on different days, the first one’s day holds on both', async () => {
    const { p: a, read, update } = await updated(T('06'));
    update();
    const b = await Person.make(T('06', '10'), 'b');
    join(b, all(a));
    await a.calendar();
    b.at = T('08');
    await b.calendar();
    a.at = T('09');
    sync(a, b);
    for (const p of [a, b]) {
      expect((await p.calendar()).beside).toBe(D('06'));
      expect(await sizes(p, read, '03', '10')).toBe('5 2 2 5 5 5 5 5');
    }
    expect(text(a)).toBe(text(b));
  });

  it('with none ever on, nothing is written', async () => {
    const p = await Person.make(T('03'));
    await p.habit({}, D('03'));
    await p.calendar();
    expect(p.ledger.calendar.get('me')).toBeUndefined();
  });
});

describe('an app before this one on another device', () => {
  it('ends one that has no end: it is ended here', async () => {
    const p = await Person.make(T('03'));
    const v = await other(p, 'Skin care');
    await on(p, v, D('03'));
    const me = p.ledger.calendar.get('me')!;
    // It writes the row whole, with what it doesn't know of it
    p.ledger.calendar.set('me', { ...me, switches: me.switches.map((s) => ({ ...s, end: D('04'), changed: s.changed + 1 })) });
    expect((await p.calendar()).switches).toMatchObject([{ endDate: D('04') }]);
  });

  it('removes one, and puts away what is in another too: that stays there', async () => {
    const a = await Person.make(T('03'));
    const [skin, night] = [await other(a, 'Skin care'), await other(a, 'Tahajjud')];
    const id = await a.habit({ name: 'Water', ...TIMES, onlyIn: skin }, D('03'));
    await routines(a, id, [skin, night], D('03'));
    await on(a, night, D('03'));
    const records = all(a);
    const h = records.get(`habit/${id}`) as { changed: number };
    records.set(`habit/${id}`, { ...h, archived: Date.parse(T('04')), changed: Date.parse(T('04')) });
    records.set(`version/${skin}`, { ...records.get(`version/${skin}`), dropped: Date.parse(T('04')), changed: Date.parse(T('04')) });
    join(a, records);
    a.at = T('05');
    expect((await a.item(id)).archivedAt).toBeNull();
    expect(await sizes(a, id, '03', '06')).toBe('1 1 1 1');
  });
});

it('asks at least as much: of the same thing, on all of its days', () => {
  const plan = (p: object) => ({ unit: 'PAGES', target: 5, days: [0, 1, 2, 3, 4, 5, 6], prayers: [], steps: [], ...p }) as Parameters<typeof asksAll>[0];
  const yes: [object, object][] = [[{}, {}], [{ target: 6 }, {}], [{}, { days: [1] }], [{}, { perWeek: 3 }], [{}, { every: { days: 3, from: '2027-01-01' } }], [{ perWeek: 4 }, { perWeek: 3 }], [{ days: [1, 2, 3] }, { days: [1, 3] }], [{ days: [1, 2, 3] }, { perWeek: 3 }]];
  const no: [object, object][] = [[{ target: 4 }, {}], [{ unit: 'MINUTES' }, {}], [{ days: [1] }, {}], [{ perWeek: 6 }, {}], [{ target: 20, days: [1] }, { days: [2] }], [{ perWeek: 3 }, { days: [1] }], [{ every: { days: 2, from: '2027-01-01' } }, { every: { days: 3, from: '2027-01-01' } }], [{ unit: 'COUNT', word: 'glasses' }, { unit: 'COUNT', word: 'cups' }]];
  expect(yes.map(([a, b]) => asksAll(plan(a), plan(b)))).toEqual(yes.map(() => true));
  expect(no.map(([a, b]) => asksAll(plan(a), plan(b)))).toEqual(no.map(() => false));
});

it('whatever is done with the others, every day asks at least what the main routine does', async () => {
  let seed = 7;
  const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 8; round++) {
    const p = await Person.make(T('03'), `r${round}`);
    const read = await p.habit({}, D('03'));
    const ids = [await p.version(), await p.version('HARD', 'A hard week'), await other(p, 'Exams')];
    for (let n = 0, day = D('03'); n < 25; n++, day = addDays(day, roll(2))) {
      p.at = `${day}T09:00:00Z`;
      const v = ids[roll(3)]!;
      const { switches } = await p.calendar();
      const op = roll(5);
      if (op === 0) await on(p, v, day, roll(2) ? null : addDays(day, roll(9)));
      else if (op === 1) await p.say(v, read, [{ as: 'OUT' }, { as: 'SAME' }, OWN(1 + roll(12)), OWN(1 + roll(12), { days: [roll(7)] })][roll(4)]!, day);
      else if (op === 2 && switches.length) await p.send('PUT', `/routine/switches/${switches[roll(switches.length)]!.id}`, { endDate: roll(3) ? addDays(day, roll(6) - 1) : null });
      else if (op === 3) await p.send('PUT', `/routine/items/${read}/plan`, { from: day, unit: 'PAGES', target: 1 + roll(8) });
      const item = await p.item(read);
      const main = p.ledger.habits.get(read)!;
      for (const d of eachDay(D('03'), addDays(day, 12))) expect([d, asksAll(spanOn(item, d)!, spanOn(main, d)!)]).toEqual([d, true]);
    }
  }
}, 60_000);
